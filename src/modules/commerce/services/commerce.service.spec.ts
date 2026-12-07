import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CommerceService } from './commerce.service';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { Voucher } from '../entities/voucher.entity';
import { ShoppingService } from '../../shopping/services/shopping.service';
import { FinanceService } from '../../finance/services/finance.service';
import { SepayClientService } from '../../finance/services/sepay-client.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { PaymentMethod } from '../enums/payment-method.enum';
import { BadRequestException } from '@nestjs/common';

describe('CommerceService - Direct Payment', () => {
  let service: CommerceService;

  const mockDataSource = {
    transaction: jest.fn((callback) => callback(mockEntityManager)),
  };

  const mockEntityManager = {
    save: jest.fn(),
    create: jest.fn((entity, data) => data),
    findOne: jest.fn(),
    getRepository: jest.fn(),
  };

  const mockShoppingService = {
    getCartForCheckout: jest.fn(),
    clearCart: jest.fn(),
  };

  const mockIdempotencyService = {
    hash: jest.fn(),
    begin: jest.fn(),
    complete: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommerceService,
        { provide: SepayClientService, useValue: {} },
        {
          provide: getRepositoryToken(Voucher),
          useValue: { createQueryBuilder: jest.fn() },
        },
        {
          provide: getRepositoryToken(Order),
          useValue: { createQueryBuilder: jest.fn() },
        },
        {
          provide: getRepositoryToken(OrderItem),
          useValue: {},
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
        {
          provide: ShoppingService,
          useValue: mockShoppingService,
        },
        {
          provide: FinanceService,
          useValue: {},
        },
        {
          provide: InventoryService,
          useValue: {
            reserveForOrderItem: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {},
        },
        {
          provide: IdempotencyService,
          useValue: mockIdempotencyService,
        },
      ],
    }).compile();

    service = module.get<CommerceService>(CommerceService);
  });

  describe('checkoutDirect', () => {
    it('should reject non-SEPAY_DIRECT payment method', async () => {
      const dto = {
        paymentMethod: 'INVALID' as any,
        email: 'test@example.com',
      };

      await expect(
        service.checkoutDirect(null, dto, 'idempotency-key'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject guest checkout without verification token', async () => {
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'test@example.com',
      };

      await expect(
        service.checkoutDirect(null, dto, 'idempotency-key'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should require idempotency key', async () => {
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'test@example.com',
        verificationToken: 'valid-token',
      };

      await expect(service.checkoutDirect(null, dto, undefined)).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
