import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { CommerceService } from './commerce.service';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { Voucher } from '../entities/voucher.entity';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentMethod } from '../enums/payment-method.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { ShoppingService } from '../../shopping/services/shopping.service';
import { FinanceService } from '../../finance/services/finance.service';
import { SepayClientService } from '../../finance/services/sepay-client.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { RedisService } from '../../../common/services/redis.service';
import { EmailVerificationService } from '../../identity/services/email-verification.service';

describe('CommerceService.refundOrder', () => {
  let service: CommerceService;
  let order: Record<string, unknown>;
  const manager = { findOne: jest.fn(), save: jest.fn() };
  const dataSource = {
    transaction: jest.fn((cb: (m: unknown) => unknown) => cb(manager)),
  };
  const finance = { credit: jest.fn(), debit: jest.fn() };
  const audit = { log: jest.fn() };
  const idempotency = {
    hash: jest.fn().mockReturnValue('hash'),
    begin: jest.fn(),
    complete: jest.fn(),
  };

  const refund = (dto: Record<string, string> = {}) =>
    service.refundOrder('o1', dto, 'key-1', 'admin-1', '1.1.1.1');

  beforeEach(async () => {
    jest.clearAllMocks();
    order = {
      id: 'o1',
      accountId: 'acc-1',
      orderNumber: 'ORD-1',
      currency: 'VND',
      totalAmount: '100000',
      refundedAmount: '0',
      status: OrderStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.SEPAY_DIRECT,
    };
    manager.findOne.mockImplementation(() => Promise.resolve(order));
    manager.save.mockImplementation((_e: unknown, v: unknown) =>
      Promise.resolve(v),
    );
    idempotency.begin.mockResolvedValue({
      state: 'NEW',
      record: { id: 'idem' },
    });
    const module = await Test.createTestingModule({
      providers: [
        CommerceService,
        { provide: SepayClientService, useValue: {} },
        { provide: getRepositoryToken(Voucher), useValue: {} },
        { provide: getRepositoryToken(Order), useValue: {} },
        { provide: getRepositoryToken(OrderItem), useValue: {} },
        { provide: DataSource, useValue: dataSource },
        { provide: ShoppingService, useValue: {} },
        { provide: FinanceService, useValue: finance },
        { provide: InventoryService, useValue: {} },
        { provide: AuditService, useValue: audit },
        { provide: IdempotencyService, useValue: idempotency },
        { provide: EmailVerificationService, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: RedisService, useValue: {} },
      ],
    }).compile();
    service = module.get(CommerceService);
    jest
      .spyOn(
        service as unknown as { serializeOrder: () => unknown },
        'serializeOrder',
      )
      .mockResolvedValue({ id: 'o1' });
  });

  const auditMetadata = () =>
    (audit.log.mock.calls[0] as [{ metadata: Record<string, unknown> }])[0]
      .metadata;

  it('fully refunds a SEPAY_DIRECT order manually without touching the wallet', async () => {
    await refund({ reason: 'Customer asked', bankReference: 'FT123456' });

    expect(finance.credit).not.toHaveBeenCalled();
    expect(order.status).toBe(OrderStatus.REFUNDED);
    expect(order.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(auditMetadata()).toMatchObject({
      method: 'MANUAL_BANK_TRANSFER',
      fullyRefunded: true,
      reason: 'Customer asked',
      bankReference: 'FT123456',
    });
    expect(idempotency.complete).toHaveBeenCalledTimes(1);
  });

  it('partially refunds a SEPAY_DIRECT order and keeps it PAID', async () => {
    await refund({
      amount: '30000',
      reason: 'Partial',
      bankReference: 'FT999',
    });

    expect(finance.credit).not.toHaveBeenCalled();
    expect(order.refundedAmount).toBe('30000.0000');
    expect(order.status).toBe(OrderStatus.PARTIALLY_REFUNDED);
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(auditMetadata()).toMatchObject({
      amount: '30000.0000',
      fullyRefunded: false,
      bankReference: 'FT999',
    });
  });

  it.each([
    [{ bankReference: 'FT123456' }],
    [{ reason: 'Customer asked' }],
    [{ reason: '   ', bankReference: 'FT123456' }],
    [{}],
  ])('rejects a SEPAY_DIRECT refund with missing details %j', async (dto) => {
    await expect(refund(dto)).rejects.toMatchObject({
      response: { errorCode: 'MANUAL_REFUND_DETAILS_REQUIRED' },
    });
    expect(finance.credit).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('rejects an amount above the remaining balance', async () => {
    await expect(
      refund({ amount: '100001', reason: 'Too much', bankReference: 'FT1' }),
    ).rejects.toMatchObject({
      response: { errorCode: 'INVALID_REFUND_AMOUNT' },
    });
    expect(manager.save).not.toHaveBeenCalled();
    expect(finance.credit).not.toHaveBeenCalled();
  });

  it('returns the stored response on idempotent replay and saves nothing', async () => {
    idempotency.begin.mockResolvedValue({
      state: 'REPLAY',
      record: { responseBody: { order: { id: 'stored' } } },
    });

    await expect(refund({})).resolves.toEqual({ order: { id: 'stored' } });
    expect(manager.findOne).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
    expect(finance.credit).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it.each([null, PaymentMethod.WALLET])(
    'records a wallet order refund (%s) without crediting the wallet',
    async (paymentMethod) => {
      order.paymentMethod = paymentMethod;

      await refund({
        amount: '40000',
        reason: 'Agreed on Zalo',
        bankReference: 'FT40000',
      });

      expect(finance.credit).not.toHaveBeenCalled();
      expect(order.refundedAmount).toBe('40000.0000');
      expect(order.status).toBe(OrderStatus.PARTIALLY_REFUNDED);
      expect(auditMetadata()).toMatchObject({
        method: 'MANUAL_BANK_TRANSFER',
        reason: 'Agreed on Zalo',
        bankReference: 'FT40000',
      });
    },
  );

  it('rejects a wallet order refund without bank details', async () => {
    order.paymentMethod = null;

    await expect(refund({ amount: '40000' })).rejects.toMatchObject({
      response: { errorCode: 'MANUAL_REFUND_DETAILS_REQUIRED' },
    });
    expect(manager.save).not.toHaveBeenCalled();
  });
});
