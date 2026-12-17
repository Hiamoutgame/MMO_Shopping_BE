/**
 * Integration test với Bull thật trên Redis: chứng minh job có tên
 * 'deliver-order' (đúng như DirectPaymentHandler thêm vào queue) được
 * OrderDeliveryWorker nhận. Database được thay bằng fake.
 *
 * Chạy:  TEST_REDIS_URL=redis://127.0.0.1:56379 npx jest order-delivery.integration --runInBand
 * Không có TEST_REDIS_URL thì cả suite được bỏ qua.
 */
import { BullModule, getQueueToken } from '@nestjs/bull';
import { Test, TestingModule } from '@nestjs/testing';
import type { Queue } from 'bull';
import { DataSource } from 'typeorm';
import { InventoryService } from '../../../inventory/services/inventory.service';
import { OrderDeliveryWorker } from '../order-delivery.worker';

const REDIS_URL = process.env.TEST_REDIS_URL;
const describeRedis = REDIS_URL ? describe : describe.skip;

describeRedis('OrderDeliveryWorker with real Bull (Redis)', () => {
  const queueName = 'order-delivery';
  let moduleRef: TestingModule;
  let queue: Queue;
  const handled: string[] = [];

  beforeAll(async () => {
    const url = new URL(REDIS_URL as string);
    // Worker thật, nhưng DataSource giả: giao dịch chỉ ghi lại orderId.
    const dataSource = {
      transaction: jest.fn((cb: (manager: unknown) => Promise<unknown>) =>
        cb({
          findOne: jest.fn(
            (_entity: unknown, options: { where: { id: string } }) => {
              handled.push(options.where.id);
              return Promise.resolve({
                id: options.where.id,
                deliveredAt: new Date(),
              });
            },
          ),
        }),
      ),
    };

    moduleRef = await Test.createTestingModule({
      imports: [
        BullModule.forRoot({
          redis: { host: url.hostname, port: Number(url.port) || 6379, db: 1 },
        }),
        BullModule.registerQueue({ name: queueName }),
      ],
      providers: [
        OrderDeliveryWorker,
        { provide: DataSource, useValue: dataSource },
        { provide: InventoryService, useValue: {} },
      ],
    }).compile();
    await moduleRef.init();
    queue = moduleRef.get(getQueueToken(queueName));
    await queue.empty();
  }, 30_000);

  afterAll(async () => {
    await queue?.obliterate({ force: true });
    await moduleRef?.close();
  });

  it('routes the named job deliver-order to the worker with attempts and backoff', async () => {
    const job = await queue.add(
      'deliver-order',
      { orderId: 'order-it-1' },
      { attempts: 5, backoff: { type: 'exponential', delay: 5000 } },
    );
    await job.finished();

    expect(handled).toEqual(['order-it-1']);
    expect(job.opts.attempts).toBe(5);
    expect(job.opts.backoff).toEqual({ type: 'exponential', delay: 5000 });
  });
});
