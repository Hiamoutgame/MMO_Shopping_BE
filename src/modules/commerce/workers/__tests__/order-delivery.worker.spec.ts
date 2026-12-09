import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderDeliveryWorker } from '../order-delivery.worker';
import { Order } from '../../entities/order.entity';
import { InventoryService } from '../../../inventory/services/inventory.service';

describe('OrderDeliveryWorker', () => {
  let worker: OrderDeliveryWorker;
  let orderRepo: Repository<Order>;
  let inventoryService: InventoryService;

  const mockOrderRepo = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockInventoryService = {
    decryptDeliveryPayload: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderDeliveryWorker,
        {
          provide: getRepositoryToken(Order),
          useValue: mockOrderRepo,
        },
        {
          provide: InventoryService,
          useValue: mockInventoryService,
        },
      ],
    }).compile();

    worker = module.get<OrderDeliveryWorker>(OrderDeliveryWorker);
    orderRepo = module.get(getRepositoryToken(Order));
    inventoryService = module.get(InventoryService);

    jest.clearAllMocks();
  });

  describe('processOrderDelivery', () => {
    it('should decrypt payloads and mark order as delivered', async () => {
      const mockOrder = {
        id: 'order-1',
        orderNumber: 'ORD-001',
        email: 'test@example.com',
        totalAmount: '100000',
        deliveredAt: null,
        orderItems: [
          { inventoryItemId: 'inv-1' },
          { inventoryItemId: 'inv-2' },
        ],
      } as Order;

      const mockPayloads = [
        { username: 'user1', password: 'pass1' },
        { username: 'user2', password: 'pass2' },
      ];

      mockOrderRepo.findOne.mockResolvedValue(mockOrder);
      mockInventoryService.decryptDeliveryPayload
        .mockResolvedValueOnce(mockPayloads[0])
        .mockResolvedValueOnce(mockPayloads[1]);
      mockOrderRepo.save.mockResolvedValue(mockOrder);

      await worker.processOrderDelivery({
        data: { orderId: 'order-1' },
      } as any);

      expect(mockOrderRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        relations: { orderItems: true },
      });

      expect(mockInventoryService.decryptDeliveryPayload).toHaveBeenCalledTimes(
        2,
      );
      expect(mockInventoryService.decryptDeliveryPayload).toHaveBeenCalledWith(
        'inv-1',
      );
      expect(mockInventoryService.decryptDeliveryPayload).toHaveBeenCalledWith(
        'inv-2',
      );

      expect(mockOrder.deliveredAt).toBeInstanceOf(Date);
      expect(mockOrderRepo.save).toHaveBeenCalledWith(mockOrder);
    });

    it('should skip if order already delivered', async () => {
      const mockOrder = {
        id: 'order-1',
        deliveredAt: new Date(),
        orderItems: [],
      } as Order;

      mockOrderRepo.findOne.mockResolvedValue(mockOrder);

      await worker.processOrderDelivery({
        data: { orderId: 'order-1' },
      } as any);

      expect(
        mockInventoryService.decryptDeliveryPayload,
      ).not.toHaveBeenCalled();
      expect(mockOrderRepo.save).not.toHaveBeenCalled();
    });

    it('should throw if order not found', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);

      await expect(
        worker.processOrderDelivery({
          data: { orderId: 'invalid-id' },
        } as any),
      ).rejects.toThrow('Order invalid-id not found');
    });

    it('should throw if decryption fails', async () => {
      const mockOrder = {
        id: 'order-1',
        deliveredAt: null,
        orderItems: [{ inventoryItemId: 'inv-1' }],
      } as Order;

      mockOrderRepo.findOne.mockResolvedValue(mockOrder);
      mockInventoryService.decryptDeliveryPayload.mockRejectedValue(
        new Error('Decryption failed'),
      );

      await expect(
        worker.processOrderDelivery({
          data: { orderId: 'order-1' },
        } as any),
      ).rejects.toThrow();

      expect(mockOrderRepo.save).not.toHaveBeenCalled();
    });
  });
});
