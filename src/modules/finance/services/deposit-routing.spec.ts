import { DepositService } from './deposit.service';
import { Order } from '../../commerce/entities/order.entity';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';

describe('DepositService webhook routing', () => {
  const handler = { handleDirectPaymentWebhook: jest.fn() };
  const sepay = {
    config: { accountNumber: '', depositMinAmount: '10000' },
    extractPaymentCode: jest.fn().mockReturnValue('MMO123'),
  };
  const service = new DepositService(
    {} as never,
    {} as never,
    {} as never,
    { credit: jest.fn() } as never,
    sepay as never,
    {} as never,
    {} as never,
    handler as never,
  );
  const decide = (manager: unknown) =>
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
    ).decide(manager, {
      transferType: 'in',
      paymentCode: null,
      content: 'MMO123',
      amount: '100000',
    });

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

    const result = await decide(manager);

    expect(result).toBe(outcome);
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
});
