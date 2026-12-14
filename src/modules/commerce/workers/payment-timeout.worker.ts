import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryService } from '../../inventory/services/inventory.service';

@Injectable()
export class PaymentTimeoutWorker {
  private readonly logger = new Logger(PaymentTimeoutWorker.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly inventoryService: InventoryService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredOrders() {
    const startTime = Date.now();
    this.logger.debug('Starting payment timeout check');

    try {
      const expiredOrderIds = await this.findExpiredOrderIds();

      if (expiredOrderIds.length === 0) {
        this.logger.debug('No expired orders found');
        return;
      }

      this.logger.log(
        `Found ${expiredOrderIds.length} expired orders to cancel`,
      );

      let cancelled = 0;
      for (const orderId of expiredOrderIds) {
        try {
          if (await this.cancelExpiredOrder(orderId)) {
            cancelled += 1;
          }
        } catch (error) {
          this.logger.error(
            `Failed to cancel order ${orderId}: ${(error as Error).message}`,
            (error as Error).stack,
          );
        }
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `Payment timeout check completed in ${duration}ms. Cancelled ${cancelled} orders`,
      );
    } catch (error) {
      this.logger.error(
        `Payment timeout worker failed: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  private async findExpiredOrderIds(): Promise<string[]> {
    const orders = await this.orderRepo.find({
      select: { id: true },
      where: {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        expiresAt: LessThan(new Date()),
      },
    });
    return orders.map((order) => order.id);
  }

  /**
   * Hủy một đơn quá hạn. Đọc lại đơn với khóa ghi trong transaction để không
   * ghi đè đơn vừa được webhook đánh dấu PAID. Thứ tự khóa (đơn -> đơn vị kho
   * theo id) giống DirectPaymentHandler. Lỗi nhả kho làm rollback toàn bộ.
   * Trả về true nếu đơn thật sự bị hủy.
   */
  private async cancelExpiredOrder(orderId: string): Promise<boolean> {
    const cancelled = await this.orderRepo.manager.transaction(
      async (manager) => {
        const order = await manager.findOne(Order, {
          where: { id: orderId },
          lock: { mode: 'pessimistic_write' },
        });

        const stillExpired =
          order &&
          order.status === OrderStatus.PENDING &&
          order.paymentStatus === PaymentStatus.PENDING &&
          order.expiresAt != null &&
          order.expiresAt < new Date();
        if (!order || !stillExpired) {
          return false;
        }

        const items = await manager.find(OrderItem, {
          where: { orderId: order.id },
          order: { id: 'ASC' },
        });
        const released =
          await this.inventoryService.releaseReservedForOrderItems(
            manager,
            items.map((item) => item.id),
          );

        order.status = OrderStatus.CANCELLED;
        order.paymentStatus = PaymentStatus.FAILED;
        await manager.save(Order, order);

        this.logger.log(
          `Order ${order.id} cancelled: payment timeout past expiresAt, released ${released} units`,
        );
        return true;
      },
    );

    if (!cancelled) {
      this.logger.debug(`Order ${orderId} no longer expired-pending, skipped`);
    }
    return cancelled;
  }
}
