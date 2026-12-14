import { DepositService } from './deposit.service';
import { Order } from '../../commerce/entities/order.entity';
import { PaymentTransaction } from '../entities/payment-transaction.entity';
import { PaymentTransactionStatus } from '../enums/payment-transaction-status.enum';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';

describe('DepositService webhook routing', () => {
  const handler = { handleDirectPaymentWebhook: jest.fn() };
  const finance = { credit: jest.fn(), debit: jest.fn() };
  const sepay = {
    config: { accountNumber: '', depositMinAmount: '10000' },
    extractPaymentCode: jest.fn().mockReturnValue('MMO123'),
  };
  const service = new DepositService(
    {} as never,
    {} as never,
    {} as never,
    finance as never,
    sepay as never,
    {} as never,
    {} as never,
    handler as never,
  );
  const makeEvent = (): Record<string, unknown> => ({
    transferType: 'in',
    paymentCode: null,
    content: 'MMO123',
    amount: '100000',
  });
  const decide = (manager: unknown, event: unknown = makeEvent()) =>
    (
      service as unknown as {
        decide: (
          m: unknown,
          e: unknown,
        ) => Promise<{
          status: PaymentWebhookEventStatus;
          reason: string | null;
        }>;
      }
    ).decide(manager, event);

  beforeEach(() => jest.clearAllMocks());

  it('routes a code matching an order to the direct payment handler', async () => {
    const manager = {
      findOne: jest
        .fn()
        .mockImplementation((entity: unknown) =>
          Promise.resolve(entity === Order ? { id: 'o1' } : null),
        ),
    };
    const outcome = {
      status: PaymentWebhookEventStatus.IGNORED,
      reason: 'DIRECT_PAYMENT_ALREADY_PROCESSED',
    };
    handler.handleDirectPaymentWebhook.mockResolvedValue(outcome);

    const event = makeEvent();
    const result = await decide(manager, event);

    expect(result).toBe(outcome);
    expect(event.paymentCode).toBe('MMO123');
    expect(event.walletTransactionId).toBeUndefined();
    expect(finance.credit).not.toHaveBeenCalled();
    expect(finance.debit).not.toHaveBeenCalled();
    expect(handler.handleDirectPaymentWebhook).toHaveBeenCalledWith(
      expect.anything(),
      manager,
      'MMO123',
    );
  });

  it('follows the deposit path when no order matches the code', async () => {
    const manager = { findOne: jest.fn().mockResolvedValue(null) };

    const result = await decide(manager);

    expect(handler.handleDirectPaymentWebhook).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'UNKNOWN_CODE',
    });
  });

  it('credits the wallet once for a PENDING top-up code with no order', async () => {
    const payment = {
      id: 'pay-1',
      accountId: 'acc-1',
      currency: 'VND',
      amount: '100000',
      status: PaymentTransactionStatus.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
      metadata: {},
    };
    const manager = {
      findOne: jest
        .fn()
        .mockImplementation((entity: unknown) =>
          Promise.resolve(entity === PaymentTransaction ? payment : null),
        ),
      save: jest.fn().mockResolvedValue(undefined),
    };
    finance.credit.mockResolvedValue({ id: 'ledger-1' });
    const event = makeEvent();

    const result = await decide(manager, event);

    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.PROCESSED,
    });
    expect(finance.credit).toHaveBeenCalledTimes(1);
    expect(finance.credit).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        accountId: 'acc-1',
        amount: '100000',
        purpose: 'DEPOSIT',
      }),
    );
    expect(event.walletTransactionId).toBe('ledger-1');
    expect(handler.handleDirectPaymentWebhook).not.toHaveBeenCalled();
  });
});
