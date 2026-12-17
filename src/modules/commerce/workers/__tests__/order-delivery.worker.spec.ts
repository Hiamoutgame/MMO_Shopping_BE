import { OrderDeliveryWorker } from '../order-delivery.worker';
import { Order } from '../../entities/order.entity';
import { OrderStatus } from '../../enums/order-status.enum';
import { PaymentStatus } from '../../enums/payment-status.enum';
import { InventoryItemStatus } from '../../../inventory/enums/inventory-item-status.enum';

describe('OrderDeliveryWorker', () => {
  const manager = { findOne: jest.fn(), find: jest.fn(), save: jest.fn() };
  const dataSource = { transaction: jest.fn() };
  const inventoryService = { decryptDeliveryPayload: jest.fn() };
  const worker = new OrderDeliveryWorker(
    dataSource as never,
    inventoryService as never,
  );
  const job = { data: { orderId: 'order-1' } } as never;

  const makeOrder = (overrides: Record<string, unknown> = {}) => ({
    id: 'order-1',
    email: 'secret@buyer.com',
    status: OrderStatus.PROCESSING,
    paymentStatus: PaymentStatus.PAID,
    deliveredAt: null,
    ...overrides,
  });
  const line = { id: 'line-1', quantity: 2 };
  const sold = (id: string) => ({
    id,
    orderItemId: 'line-1',
    status: InventoryItemStatus.SOLD,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
    );
  });

  it('is registered under the named job deliver-order', () => {
    const meta = Reflect.getMetadata(
      'bull:module_queue_process',
      Object.getOwnPropertyDescriptor(
        OrderDeliveryWorker.prototype,
        'processOrderDelivery',
      )?.value as object,
    ) as { name?: string } | undefined;
    expect(meta?.name).toBe('deliver-order');
  });

  it('verifies units and completes the order under a row lock', async () => {
    const order = makeOrder();
    manager.findOne.mockResolvedValue(order);
    manager.find
      .mockResolvedValueOnce([line])
      .mockResolvedValueOnce([sold('u-1'), sold('u-2')]);
    inventoryService.decryptDeliveryPayload.mockReturnValue({});

    await worker.processOrderDelivery(job);

    expect(manager.findOne).toHaveBeenCalledWith(Order, {
      where: { id: 'order-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(inventoryService.decryptDeliveryPayload).toHaveBeenCalledTimes(2);
    expect(order.status).toBe(OrderStatus.COMPLETED);
    expect(order.deliveredAt).toBeInstanceOf(Date);
    expect(manager.save).toHaveBeenCalledWith(Order, order);
  });

  it('returns without changes when already delivered', async () => {
    manager.findOne.mockResolvedValue(makeOrder({ deliveredAt: new Date() }));
    await worker.processOrderDelivery(job);
    expect(manager.find).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([
    [
      'refunded',
      {
        status: OrderStatus.REFUNDED,
        paymentStatus: PaymentStatus.REFUNDED,
      },
    ],
    ['unpaid', { paymentStatus: PaymentStatus.PENDING }],
    ['not PROCESSING', { status: OrderStatus.CANCELLED }],
  ])('skips a %s order without changes', async (_n, overrides) => {
    const order = makeOrder(overrides);
    const before = { ...order };
    manager.findOne.mockResolvedValue(order);
    await worker.processOrderDelivery(job);
    expect(manager.find).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
    expect(order).toEqual(before);
  });

  it('throws if the order is not found', async () => {
    manager.findOne.mockResolvedValue(null);
    await expect(worker.processOrderDelivery(job)).rejects.toThrow(
      'Order order-1 not found',
    );
  });

  it('throws (so Bull retries) when a line has too few SOLD units', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    manager.find
      .mockResolvedValueOnce([line])
      .mockResolvedValueOnce([sold('u-1')]);
    await expect(worker.processOrderDelivery(job)).rejects.toThrow();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('throws when a unit is not SOLD', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    manager.find
      .mockResolvedValueOnce([line])
      .mockResolvedValueOnce([
        sold('u-1'),
        { ...sold('u-2'), status: InventoryItemStatus.RESERVED },
      ]);
    await expect(worker.processOrderDelivery(job)).rejects.toThrow();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('throws when a payload cannot be decrypted, without leaking it', async () => {
    manager.findOne.mockResolvedValue(makeOrder());
    manager.find
      .mockResolvedValueOnce([line])
      .mockResolvedValueOnce([sold('u-1'), sold('u-2')]);
    inventoryService.decryptDeliveryPayload.mockImplementation(() => {
      throw new Error('bad tag user:pass');
    });
    const error = (await worker
      .processOrderDelivery(job)
      .catch((e: unknown) => e)) as Error;
    expect(error).toBeInstanceOf(Error);
    expect(error.message).not.toContain('user:pass');
    expect(manager.save).not.toHaveBeenCalled();
  });
});
