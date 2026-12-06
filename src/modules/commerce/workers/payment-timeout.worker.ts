import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryService } from '../../inventory/services/inventory.service';
import { AuditService } from '../../system/services/audit.service';

@Injectable()
export class PaymentTimeoutWorker {
  private readonly logger = new Logger(PaymentTimeoutWorker.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredOrders() {
    const startTime = Date.now();
    this.logger.debug('Starting payment timeout check');

    try {
      const expiredOrders = await this.findExpiredOrders();

      if (expiredOrders.length === 0) {
        this.logger.debug('No expired orders found');
        return;
      }

      this.logger.log(
        `Found ${expiredOrders.length} expired orders to cancel`,
      );

      for (const order of expiredOrders) {
        try {
          await this.cancelExpiredOrder(order);
        } catch (error) {
          this.logger.error(
            `Failed to cancel order ${order.id}: ${error.message}`,
            error.stack,
          );
        }
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `Payment timeout check completed in ${duration}ms. Cancelled ${expiredOrders.length} orders`,
      );
    } catch (error) {
      this.logger.error(
        `Payment timeout worker failed: ${error.message}`,
        error.stack,
      );
    }
  }

  private async findExpiredOrders(): Promise<Order[]> {
    const now = new Date();

    return this.orderRepo.find({
      where: {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        expiresAt: LessThan(now),
      },
      relations: { orderItems: true },
    });
  }

  private async cancelExpiredOrder(order: Order): Promise<void> {
    this.logger.debug(`Cancelling expired order ${order.id}`);

    await this.orderRepo.manager.transaction(async (manager) => {
      await this.releaseInventory(order, manager);

      order.status = OrderStatus.CANCELLED;
      order.orderStatus = OrderStatus.CANCELLED;
      order.paymentStatus = PaymentStatus.FAILED;
      order.updatedAt = new Date();
      await manager.save(Order, order);

      await this.auditService.log({
        adminAccountId: 'SYSTEM',
        action: 'ORDER_CANCELLED_TIMEOUT',
        targetType: 'Order',
        targetId: order.id,
        metadata: {
          reason: 'Payment timeout - order expired after 15 minutes',
          expiresAt: order.expiresAt,
        },
        manager,
      });
    });

    this.logger.log(`Successfully cancelled expired order ${order.id}`);
  }

  private async releaseInventory(
    order: Order,
    manager: any,
  ): Promise<void> {
    for (const item of order.orderItems) {
      if (!item.inventoryItemId) {
        continue;
      }
      try {
        await this.inventoryService.releaseReservation(
          item.inventoryItemId,
          item.quantity,
          manager,
        );

        this.logger.debug(
          `Released ${item.quantity} units of inventory ${item.inventoryItemId}`,
        );
      } catch (error) {
        this.logger.error(
          `Failed to release inventory ${item.inventoryItemId}: ${error.message}`,
        );
      }
    }
  }
}
