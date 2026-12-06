import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentTimeoutWorker } from './payment-timeout.worker';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryService } from '../../inventory/services/inventory.service';
import { AuditService } from '../../system/services/audit.service';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';

describe('PaymentTimeoutWorker', () => {
  let worker: PaymentTimeoutWorker;
  let orderRepo: jest.Mocked<Repository<Order>>;
  let inventoryService: jest.Mocked<InventoryService>;
  let auditService: jest.Mocked<AuditService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentTimeoutWorker,
        {
          provide: getRepositoryToken(Order),
          useValue: {
            find: jest.fn(),
            manager: {
              transaction: jest.fn(),
              save: jest.fn(),
            },
          },
        },
        {
          provide: getRepositoryToken(OrderItem),
          useValue: {},
        },
        {
          provide: InventoryService,
          useValue: {
            releaseReservation: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
      ],
    }).compile();

    worker = module.get<PaymentTimeoutWorker>(PaymentTimeoutWorker);
    orderRepo = module.get(getRepositoryToken(Order));
    inventoryService = module.get(InventoryService);
    auditService = module.get(AuditService);
  });

  describe('handleExpiredOrders', () => {
    it('should do nothing if no expired orders', async () => {
      orderRepo.find.mockResolvedValue([]);

      await worker.handleExpiredOrders();

      expect(orderRepo.find).toHaveBeenCalled();
      expect(orderRepo.manager.transaction).not.toHaveBeenCalled();
    });

    it('should cancel expired orders and release inventory', async () => {
      const mockOrder: Partial<Order> = {
        id: 'order-1',
        orderStatus: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        expiresAt: new Date(Date.now() - 1000),
        orderItems: [
          {
            id: 'item-1',
            inventoryId: 'inv-1',
            quantity: 2,
          } as OrderItem,
        ],
      };

      orderRepo.find.mockResolvedValue([mockOrder as Order]);
      orderRepo.manager.transaction.mockImplementation(async (cb) => {
        const manager = {
          save: jest.fn().mockResolvedValue(mockOrder),
        };
        return cb(manager);
      });

      await worker.handleExpiredOrders();

      expect(orderRepo.find).toHaveBeenCalledWith({
        where: {
          orderStatus: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.UNPAID,
          expiresAt: expect.any(Object),
        },
        relations: ['orderItems'],
      });

      expect(inventoryService.releaseReservation).toHaveBeenCalledWith(
        'inv-1',
        2,
        expect.any(Object),
      );

      expect(auditService.log).toHaveBeenCalledWith({
        adminAccountId: 'SYSTEM',
        action: 'ORDER_CANCELLED_TIMEOUT',
        targetType: 'Order',
        targetId: 'order-1',
        metadata: expect.objectContaining({
          reason: 'Payment timeout - order expired after 15 minutes',
        }),
        manager: expect.any(Object),
      });
    });

    it('should continue processing if one order fails', async () => {
      const order1: Partial<Order> = {
        id: 'order-1',
        orderStatus: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        expiresAt: new Date(Date.now() - 1000),
        orderItems: [],
      };

      const order2: Partial<Order> = {
        id: 'order-2',
        orderStatus: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        expiresAt: new Date(Date.now() - 1000),
        orderItems: [],
      };

      orderRepo.find.mockResolvedValue([order1 as Order, order2 as Order]);
      orderRepo.manager.transaction
        .mockRejectedValueOnce(new Error('DB error'))
        .mockResolvedValueOnce(undefined);

      await worker.handleExpiredOrders();

      expect(orderRepo.manager.transaction).toHaveBeenCalledTimes(2);
    });
  });
});
