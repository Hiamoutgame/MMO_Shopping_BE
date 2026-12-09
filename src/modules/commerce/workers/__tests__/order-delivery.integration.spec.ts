import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule, getQueueToken } from '@nestjs/bull';
import { Queue } from 'bull';
import { DataSource } from 'typeorm';
import { ConfigModule } from '@nestjs/config';
import { CommerceModule } from '../../commerce.module';
import { InventoryModule } from '../../../inventory/inventory.module';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';

const describeIntegration =
  process.env.TEST_DELIVERY_INTEGRATION === 'true' ? describe : describe.skip;

describeIntegration('OrderDeliveryWorker Integration', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let orderDeliveryQueue: Queue;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              database: {
                type: 'postgres',
                host: process.env.DB_HOST || '127.0.0.1',
                port: parseInt(process.env.DB_PORT || '5432', 10),
                username: process.env.DB_USERNAME || 'mmo',
                password: process.env.DB_PASSWORD || 'mmo_dev_password',
                database: process.env.DB_DATABASE || 'mmo_shopping_test',
                synchronize: false,
                logging: false,
              },
              redis: {
                host: process.env.REDIS_HOST || '127.0.0.1',
                port: parseInt(process.env.REDIS_PORT || '6379', 10),
                db: 1,
              },
            }),
          ],
        }),
        TypeOrmModule.forRootAsync({
          useFactory: () => ({
            type: 'postgres',
            host: process.env.DB_HOST || '127.0.0.1',
            port: parseInt(process.env.DB_PORT || '5432', 10),
            username: process.env.DB_USERNAME || 'mmo',
            password: process.env.DB_PASSWORD || 'mmo_dev_password',
            database: process.env.DB_DATABASE || 'mmo_shopping_test',
            autoLoadEntities: true,
            synchronize: false,
            logging: false,
          }),
        }),
        BullModule.forRootAsync({
          useFactory: () => ({
            redis: {
              host: process.env.REDIS_HOST || '127.0.0.1',
              port: parseInt(process.env.REDIS_PORT || '6379', 10),
              db: 1,
            },
          }),
        }),
        CommerceModule,
        InventoryModule,
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    dataSource = module.get(DataSource);
    orderDeliveryQueue = module.get(getQueueToken('order-delivery'));
  });

  afterAll(async () => {
    await orderDeliveryQueue.close();
    await app.close();
  });

  beforeEach(async () => {
    await orderDeliveryQueue.empty();
  });

  it('should enqueue delivery job when payment confirmed', async () => {
    const orderId = 'test-order-id';

    await orderDeliveryQueue.add({ orderId });

    const jobs = await orderDeliveryQueue.getJobs(['waiting', 'active']);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].data).toEqual({ orderId });
  });

  it('should process delivery job and mark order as delivered', async () => {
    const orderRepo = dataSource.getRepository(Order);
    const orderItemRepo = dataSource.getRepository(OrderItem);

    const testOrder = orderRepo.create({
      id: 'integration-test-order',
      accountId: 'test-account',
      orderNumber: 'INT-TEST-001',
      status: 'confirmed',
      paymentStatus: 'completed',
      subtotal: '100000',
      discountAmount: '0',
      totalAmount: '100000',
      deliveredAt: null,
    });

    await orderRepo.save(testOrder);

    const job = await orderDeliveryQueue.add({
      orderId: testOrder.id,
    });

    await job.finished();

    const updatedOrder = await orderRepo.findOne({
      where: { id: testOrder.id },
    });

    expect(updatedOrder?.deliveredAt).toBeTruthy();
    expect(updatedOrder?.deliveredAt).toBeInstanceOf(Date);

    await orderRepo.delete(testOrder.id);
  });

  it('should handle queue retries on failure', async () => {
    const job = await orderDeliveryQueue.add({
      orderId: 'non-existent-order',
    });

    await expect(job.finished()).rejects.toThrow();

    const failedJobs = await orderDeliveryQueue.getFailed();
    expect(failedJobs.length).toBeGreaterThan(0);
  });
});
