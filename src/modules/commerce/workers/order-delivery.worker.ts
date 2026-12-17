import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import type { Job } from 'bull';
import { DataSource, In } from 'typeorm';
import { Order } from '../entities/order.entity';
import { OrderItem } from '../entities/order-item.entity';
import { OrderStatus } from '../enums/order-status.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { InventoryService } from '../../inventory/services/inventory.service';

interface OrderDeliveryJob {
  orderId: string;
}

@Processor('order-delivery')
export class OrderDeliveryWorker {
  private readonly logger = new Logger(OrderDeliveryWorker.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly inventoryService: InventoryService,
  ) {}

  /**
   * Hoàn tất giao hàng: kiểm tra đủ đơn vị SOLD (giải mã được) cho từng dòng rồi
   * chuyển đơn sang COMPLETED. Người mua đọc hàng qua GET /orders/:id.
   * Không bao giờ log payload, tài khoản hay email khách.
   * TODO: gửi email giao hàng khi có cấu hình SMTP (spec 005 US4).
   */
  @Process('deliver-order')
  async processOrderDelivery(job: Job<OrderDeliveryJob>): Promise<void> {
    const { orderId } = job.data;
    this.logger.log(`Processing order delivery: ${orderId}`);

    try {
      const delivered = await this.dataSource.transaction(async (manager) => {
        const order = await manager.findOne(Order, {
          where: { id: orderId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!order) {
          throw new Error(`Order ${orderId} not found`);
        }
        if (order.deliveredAt) {
          this.logger.warn(`Order ${orderId} already delivered`);
          return false;
        }
        if (
          order.paymentStatus !== PaymentStatus.PAID ||
          order.status !== OrderStatus.PROCESSING
        ) {
          this.logger.warn(
            `Order ${orderId} not deliverable (status ${order.status}, payment ${order.paymentStatus}), skipped`,
          );
          return false;
        }

        const items = await manager.find(OrderItem, {
          where: { orderId },
          order: { id: 'ASC' },
        });
        if (items.length === 0) {
          throw new Error(`Order ${orderId} has no items`);
        }
        const units = await manager.find(InventoryItem, {
          where: { orderItemId: In(items.map((item) => item.id)) },
          order: { id: 'ASC' },
        });

        for (const item of items) {
          const lineUnits = units.filter(
            (unit) => unit.orderItemId === item.id,
          );
          if (
            lineUnits.length !== item.quantity ||
            lineUnits.some((unit) => unit.status !== InventoryItemStatus.SOLD)
          ) {
            throw new Error(
              `Order ${orderId} line ${item.id} does not have ${item.quantity} SOLD units`,
            );
          }
          for (const unit of lineUnits) {
            try {
              this.inventoryService.decryptDeliveryPayload(unit);
            } catch {
              throw new Error(
                `Order ${orderId} inventory ${unit.id} payload cannot be decrypted`,
              );
            }
          }
        }

        order.status = OrderStatus.COMPLETED;
        order.deliveredAt = new Date();
        await manager.save(Order, order);
        return true;
      });

      if (delivered) {
        this.logger.log(`Order ${orderId} completed`);
      }
    } catch (error) {
      this.logger.error(
        `Failed to deliver order ${orderId}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw error;
    }
  }
}
