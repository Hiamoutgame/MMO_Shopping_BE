import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryService } from '../../inventory/services/inventory.service';

/**
 * Hạn thanh toán của đơn chờ được giữ trong bộ nhớ để cron mỗi phút không
 * phải query DB. Neon chỉ tự tắt khi không có query trong 5 phút, nên một cron
 * query DB mỗi phút giữ DB thức 24/7. DB chỉ được đọc lại toàn bộ khi khởi
 * động, khi cron lỗi và một lần mỗi ngày, để bắt đơn mà track() bỏ lỡ.
 */
@Injectable()
export class PaymentTimeoutWorker {
  private readonly logger = new Logger(PaymentTimeoutWorker.name);
  private readonly deadlines = new Map<string, number>();
  private resyncNeeded = true;

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly inventoryService: InventoryService,
  ) {}

  track(orderId: string, expiresAt: Date) {
    this.deadlines.set(orderId, expiresAt.getTime());
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  requestResync() {
    this.resyncNeeded = true;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredOrders() {
    try {
      if (this.resyncNeeded) {
        this.resyncNeeded = false;
        await this.resync();
      }
    } catch (error) {
      this.resyncNeeded = true;
      this.logger.error(
        `Payment timeout resync failed: ${(error as Error).message}`,
        (error as Error).stack,
      );
      return;
    }

    const now = Date.now();
    const dueOrderIds = [...this.deadlines]
      .filter(([, deadline]) => deadline <= now)
      .map(([orderId]) => orderId);
    if (dueOrderIds.length === 0) return;

    let cancelled = 0;
    for (const orderId of dueOrderIds) {
      try {
        if (await this.cancelExpiredOrder(orderId)) {
          cancelled += 1;
        }
        this.deadlines.delete(orderId);
      } catch (error) {
        this.logger.error(
          `Failed to cancel order ${orderId}: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }
    this.logger.log(
      `Payment timeout: checked ${dueOrderIds.length} due orders, cancelled ${cancelled}`,
    );
  }

  private async resync() {
    const orders = await this.orderRepo.find({
      select: { id: true, expiresAt: true },
      where: {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        expiresAt: Not(IsNull()),
      },
    });
    for (const order of orders) {
      this.track(order.id, order.expiresAt!);
    }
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
