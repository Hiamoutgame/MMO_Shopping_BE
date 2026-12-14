import { Order } from '../../commerce/entities/order.entity';
import { DirectPaymentHandler } from './direct-payment-handler.service';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';

describe('DirectPaymentHandler', () => {
  const deliveryQueue = { add: jest.fn() };
  const notificationQueue = { add: jest.fn() };
  const manager = { findOne: jest.fn(), save: jest.fn(), update: jest.fn() };
  const handler = new DirectPaymentHandler(
    {} as never,
    {} as never,
    deliveryQueue as never,
    notificationQueue as never,
    {} as never,
  );

  const makeOrder = (overrides: Record<string, unknown> = {}) => ({
    id: 'order-1',
    accountId: 'acc-1',
    shopId: null,
    email: 'a@b.com',
    totalAmount: '100000.0000',
    paymentStatus: PaymentStatus.PENDING,
    status: OrderStatus.PENDING,
    orderStatus: OrderStatus.PENDING,
    expiresAt: new Date(Date.now() + 60_000),
    items: [
      { inventoryItemId: 'inv-1', productName: 'P', product: { name: 'P' } },
    ],
    ...overrides,
  });

  const event = (amount: string) =>
    ({ amount, paymentCode: null, content: 'MMO123' }) as never;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('processes a valid payment and defers queue jobs', async () => {
    const order = makeOrder();
    manager.findOne.mockResolvedValue(order);

    const result = await handler.handleDirectPaymentWebhook(
      event('100000'),
      manager as never,
      'MMO123',
    );

    expect(result.status).toBe(PaymentWebhookEventStatus.PROCESSED);
    expect(result).not.toHaveProperty('walletTransactionId');
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(order.status).toBe(OrderStatus.PROCESSING);
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), ['inv-1'], {
      status: InventoryItemStatus.SOLD,
    });
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(manager.save).toHaveBeenCalledWith(Order, order);
    expect(deliveryQueue.add).not.toHaveBeenCalled();
    expect(notificationQueue.add).not.toHaveBeenCalled();

    await result.postCommit?.();
    expect(deliveryQueue.add).toHaveBeenCalledWith('deliver-order', {
      orderId: 'order-1',
    });
    expect(notificationQueue.add).toHaveBeenCalledTimes(1);
  });

  it('ignores duplicate webhook for a PAID order', async () => {
    manager.findOne.mockResolvedValue(
      makeOrder({ paymentStatus: PaymentStatus.PAID }),
    );
    const result = await handler.handleDirectPaymentWebhook(
      event('100000'),
      manager as never,
      'MMO123',
    );
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.IGNORED,
      reason: 'DIRECT_PAYMENT_ALREADY_PROCESSED',
    });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('flags cancelled order as late without touching inventory', async () => {
    manager.findOne.mockResolvedValue(
      makeOrder({ status: OrderStatus.CANCELLED }),
    );
    const result = await handler.handleDirectPaymentWebhook(
      event('100000'),
      manager as never,
      'MMO123',
    );
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_LATE',
    });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('flags expired pending order as late', async () => {
    manager.findOne.mockResolvedValue(
      makeOrder({ expiresAt: new Date(Date.now() - 1000) }),
    );
    const result = await handler.handleDirectPaymentWebhook(
      event('100000'),
      manager as never,
      'MMO123',
    );
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_LATE',
    });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('flags real amount mismatch', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    const result = await handler.handleDirectPaymentWebhook(
      event('99999'),
      manager as never,
      'MMO123',
    );
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_AMOUNT_MISMATCH',
    });
    expect(manager.save).not.toHaveBeenCalled();
  });
});
