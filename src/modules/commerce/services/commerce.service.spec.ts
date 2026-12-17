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
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { QueryOrdersDto } from '../dto/order.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../../common/services/redis.service';
import { EmailVerificationService } from '../../identity/services/email-verification.service';

describe('CommerceService - Direct Payment', () => {
  let service: CommerceService;

  const mockDataSource = {
    transaction: jest.fn(
      (callback: (manager: typeof mockEntityManager) => unknown) =>
        callback(mockEntityManager),
    ),
  };

  const mockEntityManager = {
    save: jest.fn(),
    create: jest.fn((_entity: unknown, data: Record<string, unknown>) => data),
    findOne: jest.fn(),
    find: jest.fn(),
    getRepository: jest.fn(),
  };

  const mockOrderItemRepo = {
    find: jest.fn(),
  };

  const mockInventoryService = {
    lockSellableItems: jest.fn(),
    assignToOrderItem: jest.fn(),
    releaseReservedForOrderItems: jest.fn(),
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockShoppingService = {
    getCartForCheckout: jest.fn(),
    clearCart: jest.fn(),
    removePurchasedItems: jest.fn(),
  };

  const mockFinanceService = {
    debit: jest.fn(),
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
          useValue: mockOrderItemRepo,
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
          useValue: mockFinanceService,
        },
        {
          provide: InventoryService,
          useValue: mockInventoryService,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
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
        paymentMethod: 'INVALID' as PaymentMethod,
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
        mockInventoryService.lockSellableItems.mockResolvedValue([]);
        (
          sepayClientMock as { generatePaymentCode?: () => string }
        ).generatePaymentCode = () => 'MMOTEST';
        mockEntityManager.save.mockRejectedValueOnce(new Error('stop'));

        await expect(
          service.checkoutDirect('account-1', dto, 'idempotency-key'),
        ).rejects.toThrow('stop');

        const orderCall = mockEntityManager.create.mock.calls.find(
          ([entity]) => entity === Order,
        );
        const orderData = orderCall?.[1] as { expiresAt?: Date } | undefined;
        expect(orderData?.expiresAt).toEqual(new Date('2026-01-01T00:05:00Z'));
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

  describe('Admin Orders (T122-T124)', () => {
    const sampleOrder = (overrides: Partial<Order> = {}): Order =>
      ({
        id: 'order-1',
        accountId: 'acc-1',
        voucherId: null,
        orderNumber: 'ORD123',
        orderType: 'STANDARD',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        paymentCode: 'MMO999',
        email: 'guest@example.com',
        subtotal: '100000.0000',
        discountAmount: '0.0000',
        totalAmount: '100000.0000',
        refundedAmount: '0.0000',
        currency: 'VND',
        placedAt: new Date('2026-01-01T00:00:00Z'),
        paidAt: null,
        deliveredAt: null,
        expiresAt: new Date('2026-01-01T00:15:00Z'),
        ...overrides,
      }) as Order;

    it('accepts non-UUID accountId and filter fields in QueryOrdersDto', async () => {
      const dto = plainToInstance(QueryOrdersDto, {
        accountId: ' guest@example.com ',
        search: ' ORD123 ',
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
      });

      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
      expect(dto.accountId).toBe('guest@example.com');
      expect(dto.search).toBe('ORD123');
    });

    it('listAdminOrders filters by search, paymentStatus, paymentMethod and batch-loads items', async () => {
      const qb = {
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getManyAndCount: jest
          .fn()
          .mockResolvedValue([
            [sampleOrder({ id: 'o1' }), sampleOrder({ id: 'o2' })],
            2,
          ]),
      };
      mockOrderRepo.createQueryBuilder.mockReturnValueOnce(qb);
      mockOrderItemRepo.find.mockResolvedValueOnce([
        {
          id: 'oi-1',
          orderId: 'o1',
          productId: 'prod-1',
          productName: 'TikTok US',
          variantName: null,
          sku: null,
          unitPrice: '50000.0000',
          quantity: 2,
          totalAmount: '100000.0000',
          warrantyExpiresAt: null,
        },
      ]);

      const res = await service.listAdminOrders({
        page: 1,
        pageSize: 20,
        search: 'ORD123',
        paymentStatus: PaymentStatus.PENDING,
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
      });

      expect(qb.andWhere).toHaveBeenCalledWith(
        'order.paymentStatus = :paymentStatus',
        { paymentStatus: PaymentStatus.PENDING },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'order.paymentMethod = :paymentMethod',
        { paymentMethod: PaymentMethod.SEPAY_DIRECT },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(order.orderNumber ILIKE :search OR order.email ILIKE :search OR order.paymentCode ILIKE :search)',
        { search: '%ORD123%' },
      );
      expect(mockOrderItemRepo.find).toHaveBeenCalledTimes(1);
      expect(res.total).toBe(2);
      expect(res.items[0]).toMatchObject({
        id: 'o1',
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        paymentCode: 'MMO999',
        email: 'guest@example.com',
        paidAt: null,
        deliveredAt: null,
      });
      expect(res.items[0].items).toHaveLength(1);
      expect(res.items[1].items).toHaveLength(0);
    });

    it('listAdminOrders filters by accountId when accountId is a valid UUID', async () => {
      const qb = {
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      mockOrderRepo.createQueryBuilder.mockReturnValueOnce(qb);
      const uuid = '11111111-2222-3333-4444-555555555555';

      await service.listAdminOrders({ page: 1, pageSize: 20, accountId: uuid });

      expect(qb.andWhere).toHaveBeenCalledWith('order.accountId = :accountId', {
        accountId: uuid,
      });
    });

    it('listAdminOrders filters by email ILIKE when accountId is a non-UUID string', async () => {
      const qb = {
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      mockOrderRepo.createQueryBuilder.mockReturnValueOnce(qb);

      await service.listAdminOrders({
        page: 1,
        pageSize: 20,
        accountId: 'guest@example.com',
      });

      expect(qb.andWhere).toHaveBeenCalledWith(
        'order.email ILIKE :accountEmail',
        { accountEmail: '%guest@example.com%' },
      );
    });

    it('getAdminOrder returns serialized payment and delivery fields without sensitive data', async () => {
      const paidAt = new Date('2026-01-01T00:05:00Z');
      const deliveredAt = new Date('2026-01-01T00:06:00Z');
      mockOrderRepo.findOne.mockResolvedValueOnce({
        ...sampleOrder({
          status: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.PAID,
          paidAt,
          deliveredAt,
        }),
        idempotencyKey: 'secret-key',
        items: [
          {
            id: 'oi-1',
            productId: 'prod-1',
            productName: 'TikTok',
            variantName: null,
            sku: null,
            unitPrice: '100000.0000',
            quantity: 1,
            totalAmount: '100000.0000',
            warrantyExpiresAt: null,
          },
        ],
      });

      const res = await service.getAdminOrder('order-1');

      expect(res.order).toMatchObject({
        id: 'order-1',
        paymentMethod: PaymentMethod.SEPAY_DIRECT,
        paymentCode: 'MMO999',
        email: 'guest@example.com',
        paidAt,
        deliveredAt,
      });
      expect(res.order).not.toHaveProperty('idempotencyKey');
      expect(res.order.items[0]).not.toHaveProperty('deliveryPayload');
    });

    it('getAdminOrder throws NotFoundException when order does not exist', async () => {
      mockOrderRepo.findOne.mockResolvedValueOnce(null);

      await expect(service.getAdminOrder('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updateOrderStatus releases RESERVED inventory when transitioning PENDING -> CANCELLED and logs audit', async () => {
      const order = sampleOrder({ status: OrderStatus.PENDING });
      mockEntityManager.findOne.mockResolvedValueOnce(order);
      mockEntityManager.find.mockResolvedValueOnce([{ id: 'oi-1' }]);
      mockEntityManager.save.mockImplementationOnce(
        (_entity: unknown, saved: Order) => Promise.resolve(saved),
      );

      const res = await service.updateOrderStatus(
        'order-1',
        OrderStatus.CANCELLED,
        'admin-1',
        '127.0.0.1',
      );

      expect(mockEntityManager.findOne).toHaveBeenCalledWith(Order, {
        where: { id: 'order-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(
        mockInventoryService.releaseReservedForOrderItems,
      ).toHaveBeenCalledWith(mockEntityManager, ['oi-1']);
      expect(res.order.status).toBe(OrderStatus.CANCELLED);
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          adminAccountId: 'admin-1',
          action: 'ORDER_STATUS_UPDATE',
          targetId: 'order-1',
          metadata: {
            before: {
              status: OrderStatus.PENDING,
              paymentStatus: PaymentStatus.PENDING,
              deliveredAt: null,
            },
            after: {
              status: OrderStatus.CANCELLED,
              paymentStatus: PaymentStatus.PENDING,
              deliveredAt: null,
            },
          },
          manager: mockEntityManager,
        }),
      );
    });

    it('updateOrderStatus sets deliveredAt when transitioning PAID order to COMPLETED', async () => {
      const order = sampleOrder({
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.PAID,
        deliveredAt: null,
      });
      mockEntityManager.findOne.mockResolvedValueOnce(order);
      mockEntityManager.find.mockResolvedValueOnce([]);
      mockEntityManager.save.mockImplementationOnce(
        (_entity: unknown, saved: Order) => Promise.resolve(saved),
      );

      const res = await service.updateOrderStatus(
        'order-1',
        OrderStatus.COMPLETED,
        'admin-1',
      );

      expect(res.order.status).toBe(OrderStatus.COMPLETED);
      expect(res.order.deliveredAt).toBeInstanceOf(Date);
    });

    it.each([
      [OrderStatus.REFUNDED, OrderStatus.PENDING],
      [OrderStatus.REFUNDED, OrderStatus.PROCESSING],
      [OrderStatus.CANCELLED, OrderStatus.PENDING],
      [OrderStatus.CANCELLED, OrderStatus.PROCESSING],
      [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
      [OrderStatus.PENDING, OrderStatus.REFUNDED],
      [OrderStatus.PROCESSING, OrderStatus.PARTIALLY_REFUNDED],
    ])(
      'updateOrderStatus rejects invalid transition %s -> %s with ConflictException',
      async (fromStatus, toStatus) => {
        const order = sampleOrder({ status: fromStatus });
        mockEntityManager.findOne.mockResolvedValueOnce(order);

        await expect(
          service.updateOrderStatus('order-1', toStatus, 'admin-1'),
        ).rejects.toThrow(ConflictException);
        expect(mockEntityManager.save).not.toHaveBeenCalled();
        expect(mockAuditService.log).not.toHaveBeenCalled();
      },
    );
  });

  describe('per-account checkout (spec 008)', () => {
    const lockedAccount = (id: string, price: string) => ({
      id,
      productId: 'prod-1',
      price,
      product: { id: 'prod-1', name: 'TikTok US', warrantyDurationDays: 7 },
    });
    const cartLine = (inventoryItemId: string) => ({
      inventoryItemId,
      inventoryItem: { id: inventoryItemId, price: '1.0000' },
    });
    const walletDto = {};

    beforeEach(() => {
      mockIdempotencyService.begin.mockResolvedValue({
        state: 'NEW',
        record: {},
      });
      mockEntityManager.save.mockImplementation(
        (_entity: unknown, data: Record<string, unknown>) =>
          Promise.resolve({ id: 'saved-id', ...data }),
      );
      mockFinanceService.debit.mockResolvedValue(undefined);
      jest
        .spyOn(
          service as unknown as { serializeOrder: () => unknown },
          'serializeOrder',
        )
        .mockResolvedValue({ id: 'order-1' } as never);
    });

    it('wallet checkout of B locks only B, sells it and removes only B from the cart', async () => {
      mockShoppingService.getCartForCheckout.mockResolvedValue({
        cart: { id: 'cart-1' },
        items: [cartLine('acc-B')],
      });
      mockInventoryService.lockSellableItems.mockResolvedValue([
        lockedAccount('acc-B', '150000'),
      ]);

      await service.checkout('user-1', walletDto, 'key-1');

      expect(mockInventoryService.lockSellableItems).toHaveBeenCalledWith(
        mockEntityManager,
        ['acc-B'],
      );
      expect(mockInventoryService.assignToOrderItem).toHaveBeenCalledTimes(1);
      const call = mockInventoryService.assignToOrderItem.mock
        .calls[0] as unknown[];
      expect((call[1] as { id: string }).id).toBe('acc-B');
      expect(call[3]).toBe('SOLD');
      expect(mockFinanceService.debit).toHaveBeenCalledWith(
        mockEntityManager,
        expect.objectContaining({ amount: '150000.0000' }),
      );
      expect(mockShoppingService.removePurchasedItems).toHaveBeenCalledWith(
        mockEntityManager,
        'user-1',
        ['acc-B'],
      );
      const orderItemCall = mockEntityManager.create.mock.calls.find(
        ([entity]) => entity === OrderItem,
      );
      expect(orderItemCall?.[1]).toMatchObject({
        productId: 'prod-1',
        variantName: null,
        sku: null,
        quantity: 1,
        unitPrice: '150000.0000',
        totalAmount: '150000.0000',
      });
    });

    it('sums the price of every locked account for the order total', async () => {
      mockShoppingService.getCartForCheckout.mockResolvedValue({
        cart: { id: 'cart-1' },
        items: [cartLine('acc-A'), cartLine('acc-B')],
      });
      mockInventoryService.lockSellableItems.mockResolvedValue([
        lockedAccount('acc-A', '100000'),
        lockedAccount('acc-B', '250000.5'),
      ]);

      await service.checkout('user-1', walletDto, 'key-1');

      expect(mockInventoryService.assignToOrderItem).toHaveBeenCalledTimes(2);
      expect(mockFinanceService.debit).toHaveBeenCalledWith(
        mockEntityManager,
        expect.objectContaining({ amount: '350000.5000' }),
      );
    });

    it('fails the whole checkout when one account is no longer sellable and never debits the wallet', async () => {
      mockShoppingService.getCartForCheckout.mockResolvedValue({
        cart: { id: 'cart-1' },
        items: [cartLine('acc-A'), cartLine('acc-B')],
      });
      mockInventoryService.lockSellableItems.mockRejectedValue(
        new BadRequestException({ errorCode: 'INVENTORY_NOT_AVAILABLE' }),
      );

      await expect(
        service.checkout('user-1', walletDto as never, 'key-1'),
      ).rejects.toMatchObject({
        response: { errorCode: 'INVENTORY_NOT_AVAILABLE' },
      });

      expect(mockFinanceService.debit).not.toHaveBeenCalled();
      expect(mockInventoryService.assignToOrderItem).not.toHaveBeenCalled();
      expect(mockShoppingService.removePurchasedItems).not.toHaveBeenCalled();
      expect(mockEntityManager.save).not.toHaveBeenCalled();
    });

    it('direct checkout reserves exactly the carted account until the order expiry', async () => {
      (sepayClientMock as { buildInstructions?: unknown }).buildInstructions =
        jest.fn().mockReturnValue({
          qrImageUrl: 'qr',
          bankCode: 'B',
          accountNumber: '1',
          accountHolder: 'H',
          transferContent: 'T',
        });
      (
        sepayClientMock as { generatePaymentCode?: () => string }
      ).generatePaymentCode = () => 'MMOTEST';
      mockShoppingService.getCartForCheckout.mockResolvedValue({
        cart: { id: 'cart-1' },
        items: [cartLine('acc-B')],
      });
      mockInventoryService.lockSellableItems.mockResolvedValue([
        lockedAccount('acc-B', '90000'),
      ]);

      const res = (await service.checkoutDirect(
        'user-1',
        {
          paymentMethod: PaymentMethod.SEPAY_DIRECT,
          email: 'a@b.c',
        },
        'key-2',
      )) as { data: { totalAmount: string; expiresAt: string } };

      expect(res.data.totalAmount).toBe('90000.0000');
      expect(mockInventoryService.lockSellableItems).toHaveBeenCalledWith(
        mockEntityManager,
        ['acc-B'],
      );
      const call = mockInventoryService.assignToOrderItem.mock
        .calls[0] as unknown[];
      expect((call[1] as { id: string }).id).toBe('acc-B');
      expect(call[3]).toBe('RESERVED');
      expect((call[4] as Date).toISOString()).toBe(res.data.expiresAt);
    });
  });
});
