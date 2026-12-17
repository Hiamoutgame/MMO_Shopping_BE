import { DepositService } from './deposit.service';
import { Order } from '../../commerce/entities/order.entity';
import { PaymentWebhookEvent } from '../entities/payment-webhook-event.entity';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';

describe('DepositService.resolveEvent with direct-payment orders', () => {
  const finance = { credit: jest.fn(), getOrCreateWallet: jest.fn() };
  const audit = { log: jest.fn() };
  const sepay = { extractPaymentCode: jest.fn() };
  let manager: { findOne: jest.Mock; save: jest.Mock; create: jest.Mock };
  let event: Record<string, unknown>;
  let directOrderExists: boolean;
  const dataSource = {
    transaction: jest.fn((cb: (m: unknown) => unknown) => cb(manager)),
  };
  const service = new DepositService(
    {} as never,
    {} as never,
    dataSource as never,
    finance as never,
    sepay as never,
    {} as never,
    audit as never,
    {} as never,
  );
  const credit = () =>
    service.resolveEvent('admin-1', 'evt-1', {
      action: 'CREDIT',
      accountId: 'acc-1',
      note: 'manual',
    } as never);

  beforeEach(() => {
    jest.clearAllMocks();
    directOrderExists = true;
    event = {
      id: 'evt-1',
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      transferType: 'in',
      paymentCode: 'MMO123',
      content: 'MMO123',
      amount: '100000',
      providerEventId: 'p1',
    };
    manager = {
      findOne: jest.fn((entity: unknown) => {
        if (entity === PaymentWebhookEvent) return Promise.resolve(event);
        if (entity === Order) {
          return Promise.resolve(directOrderExists ? { id: 'o1' } : null);
        }
        return Promise.resolve({ id: 'acc-1' });
      }),
      save: jest.fn((_e: unknown, v: unknown) =>
        Promise.resolve({ id: 'pay-1', ...(v as object) }),
      ),
      create: jest.fn((_e: unknown, v: unknown) => v),
    };
    sepay.extractPaymentCode.mockReturnValue('MMO123');
    finance.getOrCreateWallet.mockResolvedValue({ id: 'w1' });
    finance.credit.mockResolvedValue({ id: 'ledger-1' });
  });

  it('rejects CREDIT on a direct-payment event without mutating anything', async () => {
    await expect(credit()).rejects.toMatchObject({
      status: 409,
      response: { errorCode: 'DIRECT_PAYMENT_NOT_CREDITABLE' },
    });
    expect(finance.credit).not.toHaveBeenCalled();
    expect(finance.getOrCreateWallet).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('also blocks when the code is only present in the content', async () => {
    event.paymentCode = null;
    await expect(credit()).rejects.toMatchObject({
      response: { errorCode: 'DIRECT_PAYMENT_NOT_CREDITABLE' },
    });
    expect(sepay.extractPaymentCode).toHaveBeenCalledWith(null, 'MMO123');
    expect(finance.credit).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('still allows IGNORE on a direct-payment event', async () => {
    await service.resolveEvent('admin-1', 'evt-1', {
      action: 'IGNORE',
      note: 'not needed',
    } as never);
    expect(event.status).toBe(PaymentWebhookEventStatus.IGNORED);
    expect(finance.credit).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it('credits exactly once when the event does not belong to an order', async () => {
    directOrderExists = false;
    await credit();
    expect(finance.credit).toHaveBeenCalledTimes(1);
    expect(event.status).toBe(PaymentWebhookEventStatus.RESOLVED);
  });
});
