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
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../../common/services/redis.service';
import { EmailVerificationService } from '../../identity/services/email-verification.service';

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

  const mockOrderRepo = {
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
  };

  const mockEmailVerification = {
    validateVerificationToken: jest.fn(),
  };

  const mockRedisService = {
    get: jest.fn(),
    set: jest.fn(),
  };

  const sepayClientMock: object = {};
  let directPaymentConfig: { enabled: boolean; timeoutMinutes: number };
  const mockConfigService = {
    get: jest.fn((key: string) =>
      key === 'directPayment' ? directPaymentConfig : undefined,
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    directPaymentConfig = { enabled: true, timeoutMinutes: 15 };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommerceService,
        { provide: SepayClientService, useValue: sepayClientMock },
        {
          provide: getRepositoryToken(Voucher),
          useValue: { createQueryBuilder: jest.fn() },
        },
        {
          provide: getRepositoryToken(Order),
          useValue: mockOrderRepo,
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
        {
          provide: EmailVerificationService,
          useValue: mockEmailVerification,
        },
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: RedisService,
          useValue: mockRedisService,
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

    it('rejects guest with invalid verification token', async () => {
      mockEmailVerification.validateVerificationToken.mockImplementation(() => {
        throw new BadRequestException({
          errorCode: 'EMAIL_VERIFICATION_INVALID',
        });
      });
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'test@example.com',
        verificationToken: 'bad',
      };
      await expect(
        service.checkoutDirect(null, dto, 'idempotency-key'),
      ).rejects.toMatchObject({
        response: { errorCode: 'EMAIL_VERIFICATION_INVALID' },
      });
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('rejects guest whose token belongs to a different email', async () => {
      mockEmailVerification.validateVerificationToken.mockImplementation(
        (_token: string, email: string) => {
          if (email !== 'owner@example.com') {
            throw new BadRequestException({
              errorCode: 'EMAIL_VERIFICATION_INVALID',
            });
          }
        },
      );
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'other@example.com',
        verificationToken: 'token-for-owner',
      };
      await expect(
        service.checkoutDirect(null, dto, 'idempotency-key'),
      ).rejects.toMatchObject({
        response: { errorCode: 'EMAIL_VERIFICATION_INVALID' },
      });
    });

    it('does not require verification for logged-in users', async () => {
      mockIdempotencyService.begin.mockResolvedValueOnce({
        state: 'REPLAY',
        record: { responseBody: { ok: true } },
      });
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'test@example.com',
      };
      await expect(
        service.checkoutDirect('account-1', dto, 'idempotency-key'),
      ).resolves.toEqual({ ok: true });
      expect(
        mockEmailVerification.validateVerificationToken,
      ).not.toHaveBeenCalled();
    });

    it('should require idempotency key', async () => {
      const dto = {
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        email: 'test@example.com',
        verificationToken: 'valid-token',
      };

      await expect(
        service.checkoutDirect(null, dto, undefined),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('checkoutDirect feature flag and timeout', () => {
    const dto = {
      paymentMethod: PaymentMethod.SEPAY_DIRECT,
      email: 'test@example.com',
    };

    it('rejects with DIRECT_PAYMENT_DISABLED before any DB work', async () => {
      directPaymentConfig.enabled = false;

      await expect(
        service.checkoutDirect('account-1', dto, 'idempotency-key'),
      ).rejects.toMatchObject({
        response: { errorCode: 'DIRECT_PAYMENT_DISABLED' },
      });
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('sets expiresAt from the configured timeout minutes', async () => {
      directPaymentConfig.timeoutMinutes = 5;
      jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00Z'));
      try {
        mockIdempotencyService.begin.mockResolvedValue({ state: 'NEW' });
        mockShoppingService.getCartForCheckout.mockResolvedValue({
          cart: { id: 'cart-1' },
          items: [],
        });
        (
          sepayClientMock as { generatePaymentCode?: () => string }
        ).generatePaymentCode = () => 'MMOTEST';
        mockEntityManager.save.mockRejectedValueOnce(new Error('stop'));

        await expect(
          service.checkoutDirect('account-1', dto, 'idempotency-key'),
        ).rejects.toThrow('stop');

        const orderData = mockEntityManager.create.mock.calls.find(
          ([entity]) => entity === Order,
        )?.[1];
        expect(orderData.expiresAt).toEqual(new Date('2026-01-01T00:05:00Z'));
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('getPaymentStatus', () => {
    it('fetches from DB on cache miss and caches result for 5s', async () => {
      mockRedisService.get.mockResolvedValueOnce(null);
      mockOrderRepo.findOne.mockResolvedValueOnce({
        id: 'order-1',
        accountId: 'user-1',
        paymentCode: 'PAY123',
        paymentStatus: 'PENDING',
        status: 'PENDING',
      });

      const res = await service.getPaymentStatus('order-1', 'user-1');
      expect(res).toEqual({
        orderId: 'order-1',
        paymentStatus: 'PENDING',
        orderStatus: 'PENDING',
      });
      expect(mockOrderRepo.findOne).toHaveBeenCalledTimes(1);
      expect(mockRedisService.set).toHaveBeenCalledWith(
        'payment-status:order-1',
        expect.any(String),
        5,
      );
    });

    it('returns cached response on cache hit without querying DB', async () => {
      mockRedisService.get.mockResolvedValueOnce(
        JSON.stringify({
          accountId: 'user-1',
          paymentCode: 'PAY123',
          payload: {
            orderId: 'order-1',
            paymentStatus: 'PAID',
            orderStatus: 'PROCESSING',
          },
        }),
      );

      const res = await service.getPaymentStatus('order-1', null, 'PAY123');
      expect(res).toEqual({
        orderId: 'order-1',
        paymentStatus: 'PAID',
        orderStatus: 'PROCESSING',
      });
      expect(mockOrderRepo.findOne).not.toHaveBeenCalled();
    });

    it('rejects unauthorized caller even on cache hit', async () => {
      mockRedisService.get.mockResolvedValueOnce(
        JSON.stringify({
          accountId: 'user-1',
          paymentCode: 'PAY123',
          payload: {
            orderId: 'order-1',
            paymentStatus: 'PAID',
            orderStatus: 'PROCESSING',
          },
        }),
      );

      await expect(
        service.getPaymentStatus('order-1', 'other-user'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
