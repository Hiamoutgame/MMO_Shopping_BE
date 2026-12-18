import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentTimeoutWorker } from './payment-timeout.worker';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryService } from '../../inventory/services/inventory.service';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';

describe('PaymentTimeoutWorker', () => {
  let worker: PaymentTimeoutWorker;
  const manager = { findOne: jest.fn(), find: jest.fn(), save: jest.fn() };
  const orderRepo = {
    find: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  const inventoryService = { releaseReservedForOrderItems: jest.fn() };

  const pendingOrder = (overrides: Partial<Order> = {}) =>
    ({
      id: 'order-1',
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      expiresAt: new Date(Date.now() - 1000),
      ...overrides,
    }) as Order;

  const due = (id: string) => ({ id, expiresAt: new Date(Date.now() - 1000) });

  beforeEach(async () => {
    jest.resetAllMocks();
    orderRepo.manager.transaction.mockImplementation(
      (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentTimeoutWorker,
        { provide: getRepositoryToken(Order), useValue: orderRepo },
        { provide: InventoryService, useValue: inventoryService },
      ],
    }).compile();
    worker = module.get(PaymentTimeoutWorker);
  });

  it('does nothing if no expired orders', async () => {
    orderRepo.find.mockResolvedValue([]);
    await worker.handleExpiredOrders();
    expect(orderRepo.manager.transaction).not.toHaveBeenCalled();
  });

  it('re-reads the order with a write lock, releases units, then cancels', async () => {
    const order = pendingOrder();
    orderRepo.find.mockResolvedValue([due('order-1')]);
    manager.findOne.mockResolvedValue(order);
    manager.find.mockResolvedValue([{ id: 'line-1' }, { id: 'line-2' }]);
    inventoryService.releaseReservedForOrderItems.mockResolvedValue(3);

    await worker.handleExpiredOrders();

    expect(manager.findOne).toHaveBeenCalledWith(Order, {
      where: { id: 'order-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.find).toHaveBeenCalledWith(OrderItem, {
      where: { orderId: 'order-1' },
      order: { id: 'ASC' },
    });
    expect(inventoryService.releaseReservedForOrderItems).toHaveBeenCalledWith(
      manager,
      ['line-1', 'line-2'],
    );
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.paymentStatus).toBe(PaymentStatus.FAILED);
    expect(manager.save).toHaveBeenCalledWith(Order, order);
  });

  it.each([
    ['already PAID', { paymentStatus: PaymentStatus.PAID }],
    ['already PROCESSING', { status: OrderStatus.PROCESSING }],
    ['no longer expired', { expiresAt: new Date(Date.now() + 60_000) }],
  ])('skips an order that is %s after the re-read', async (_n, overrides) => {
    const order = pendingOrder(overrides);
    orderRepo.find.mockResolvedValue([due('order-1')]);
    manager.findOne.mockResolvedValue(order);

    await worker.handleExpiredOrders();

    expect(
      inventoryService.releaseReservedForOrderItems,
    ).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
    expect(order.status).not.toBe(OrderStatus.CANCELLED);
  });

  it('does not swallow a release failure: nothing is saved', async () => {
    orderRepo.find.mockResolvedValue([due('order-1')]);
    manager.findOne.mockResolvedValue(pendingOrder());
    manager.find.mockResolvedValue([{ id: 'line-1' }]);
    inventoryService.releaseReservedForOrderItems.mockRejectedValue(
      new Error('lock timeout'),
    );

    await worker.handleExpiredOrders();

    expect(manager.save).not.toHaveBeenCalled();
  });

  it('continues with the next order if one fails', async () => {
    orderRepo.find.mockResolvedValue([due('order-1'), due('order-2')]);
    orderRepo.manager.transaction
      .mockRejectedValueOnce(new Error('DB error'))
      .mockResolvedValueOnce(true);

    await worker.handleExpiredOrders();

    expect(orderRepo.manager.transaction).toHaveBeenCalledTimes(2);
  });

  it('reads the DB once, then only for tracked orders that are due', async () => {
    orderRepo.find.mockResolvedValue([]);
    await worker.handleExpiredOrders();
    await worker.handleExpiredOrders();
    expect(orderRepo.find).toHaveBeenCalledTimes(1);

    worker.track('order-2', new Date(Date.now() + 60_000));
    await worker.handleExpiredOrders();
    expect(orderRepo.manager.transaction).not.toHaveBeenCalled();

    worker.track('order-3', new Date(Date.now() - 1));
    manager.findOne.mockResolvedValue(pendingOrder({ id: 'order-3' }));
    manager.find.mockResolvedValue([]);
    await worker.handleExpiredOrders();
    expect(manager.findOne).toHaveBeenCalledTimes(1);
    expect(orderRepo.find).toHaveBeenCalledTimes(1);

    await worker.handleExpiredOrders();
    expect(manager.findOne).toHaveBeenCalledTimes(1);
  });

  it('retries a failed cancel on the next tick', async () => {
    orderRepo.find.mockResolvedValue([due('order-1')]);
    orderRepo.manager.transaction
      .mockRejectedValueOnce(new Error('DB error'))
      .mockResolvedValueOnce(true);

    await worker.handleExpiredOrders();
    await worker.handleExpiredOrders();

    expect(orderRepo.manager.transaction).toHaveBeenCalledTimes(2);
  });

  it('re-reads the DB after requestResync', async () => {
    orderRepo.find.mockResolvedValue([]);
    await worker.handleExpiredOrders();
    worker.requestResync();
    await worker.handleExpiredOrders();
    expect(orderRepo.find).toHaveBeenCalledTimes(2);
  });
});
