import { In } from 'typeorm';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { Order } from '../../commerce/entities/order.entity';
import { DirectPaymentHandler } from './direct-payment-handler.service';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';

describe('DirectPaymentHandler', () => {
  const deliveryQueue = { add: jest.fn() };
  const notificationQueue = { add: jest.fn() };
  const manager = {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };
  const shoppingService = { removePurchasedItems: jest.fn() };
  const handler = new DirectPaymentHandler(
    deliveryQueue as never,
    notificationQueue as never,
    shoppingService as never,
  );

  const makeOrder = (overrides: Record<string, unknown> = {}) => ({
    id: 'order-1',
    accountId: 'acc-1',
    email: 'secret@buyer.com',
    totalAmount: '100000.0000',
    paymentStatus: PaymentStatus.PENDING,
    status: OrderStatus.PENDING,
    paidAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  });

  const unit = (id: string, orderItemId: string, status: InventoryItemStatus) =>
    ({ id, orderItemId, status }) as never;

  // Mỗi dòng đơn = một tài khoản TikTok (quantity 1).
  const lines = [
    { id: 'line-1', quantity: 1, productName: 'TikTok US', productId: 'p-1' },
    { id: 'line-2', quantity: 1, productName: 'TikTok US', productId: 'p-1' },
  ];
  const readyUnits = () => [
    unit('u-1', 'line-1', InventoryItemStatus.RESERVED),
    unit('u-2', 'line-2', InventoryItemStatus.RESERVED),
  ];

  const event = (amount: string) =>
    ({ amount, paymentCode: null, content: 'MMO123' }) as never;

  const run = (amount = '100000') =>
    handler.handleDirectPaymentWebhook(
      event(amount),
      manager as never,
      'MMO123',
    );

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('locks only the order row (no relations)', async () => {
    manager.findOne.mockResolvedValue(null);
    await run();
    expect(manager.findOne).toHaveBeenCalledWith(Order, {
      where: { paymentCode: 'MMO123' },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it('sells exactly the reserved units and defers queue jobs', async () => {
    const order = makeOrder();
    manager.findOne.mockResolvedValue(order);
    manager.find
      .mockResolvedValueOnce(lines)
      .mockResolvedValueOnce(readyUnits());

    const result = await run();

    expect(result.status).toBe(PaymentWebhookEventStatus.PROCESSED);
    expect(result).not.toHaveProperty('walletTransactionId');
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(order.status).toBe(OrderStatus.PROCESSING);
    expect(order.paidAt).toBeInstanceOf(Date);
    expect(manager.find).toHaveBeenNthCalledWith(
      2,
      InventoryItem,
      expect.objectContaining({
        where: { orderItemId: In(['line-1', 'line-2']) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      }),
    );
    expect(manager.update).toHaveBeenCalledWith(
      InventoryItem,
      { id: In(['u-1', 'u-2']) },
      {
        status: InventoryItemStatus.SOLD,
        soldAt: expect.any(Date) as Date,
        reservedUntil: null,
      },
    );
    expect(manager.save).toHaveBeenCalledWith(Order, order);
    expect(shoppingService.removePurchasedItems).toHaveBeenCalledTimes(1);
    expect(shoppingService.removePurchasedItems).toHaveBeenCalledWith(
      manager,
      'acc-1',
      ['u-1', 'u-2'],
    );
    expect(deliveryQueue.add).not.toHaveBeenCalled();
    expect(notificationQueue.add).not.toHaveBeenCalled();

    await result.postCommit?.();
    expect(deliveryQueue.add).toHaveBeenCalledWith(
      'deliver-order',
      { orderId: 'order-1' },
      { attempts: 5, backoff: { type: 'exponential', delay: 5000 } },
    );
    expect(notificationQueue.add).toHaveBeenCalledWith(
      'push-loop-animation',
      expect.objectContaining({
        customerName: 'Khách hàng',
        productName: 'TikTok US',
      }),
    );
    expect(JSON.stringify(notificationQueue.add.mock.calls)).not.toContain(
      'secret@buyer.com',
    );
  });

  it.each([
    [
      'a line whose account is missing',
      [unit('u-1', 'line-1', InventoryItemStatus.RESERVED)],
    ],
    [
      'an account that is not RESERVED',
      [
        unit('u-1', 'line-1', InventoryItemStatus.RESERVED),
        unit('u-2', 'line-2', InventoryItemStatus.AVAILABLE),
      ],
    ],
    [
      'an extra account on a line',
      [...readyUnits(), unit('u-3', 'line-1', InventoryItemStatus.RESERVED)],
    ],
    ['no units', []],
  ])('needs review and changes nothing with %s', async (_name, units) => {
    const order = makeOrder();
    manager.findOne.mockResolvedValue(order);
    manager.find.mockResolvedValueOnce(lines).mockResolvedValueOnce(units);

    const result = await run();

    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_INVENTORY_UNAVAILABLE',
    });
    expect(order.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(manager.save).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
    expect(shoppingService.removePurchasedItems).not.toHaveBeenCalled();
  });

  it('needs review when the order has no lines', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    manager.find.mockResolvedValueOnce([]);
    const result = await run();
    expect(result).toMatchObject({
      reason: 'DIRECT_PAYMENT_INVENTORY_UNAVAILABLE',
    });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([PaymentStatus.PAID, PaymentStatus.REFUNDED])(
    'needs review for a second transfer when the order is %s',
    async (paymentStatus) => {
      manager.findOne.mockResolvedValue(makeOrder({ paymentStatus }));
      const result = await run();
      expect(result).toMatchObject({
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'DIRECT_PAYMENT_ALREADY_PROCESSED',
      });
      expect(manager.save).not.toHaveBeenCalled();
      expect(manager.update).not.toHaveBeenCalled();
      expect(shoppingService.removePurchasedItems).not.toHaveBeenCalled();
    },
  );

  it('flags cancelled order as late without touching inventory', async () => {
    manager.findOne.mockResolvedValue(
      makeOrder({ status: OrderStatus.CANCELLED }),
    );
    const result = await run();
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
    const result = await run();
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_LATE',
    });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('flags real amount mismatch', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    const result = await run('99999');
    expect(result).toMatchObject({
      status: PaymentWebhookEventStatus.NEEDS_REVIEW,
      reason: 'DIRECT_PAYMENT_AMOUNT_MISMATCH',
    });
    expect(manager.save).not.toHaveBeenCalled();
  });
});
