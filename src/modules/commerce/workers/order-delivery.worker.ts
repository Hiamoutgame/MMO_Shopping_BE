import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Job } from 'bull';
import { Repository } from 'typeorm';
import { Order } from '../entities/order.entity';
import { InventoryService } from '../../inventory/services/inventory.service';

interface OrderDeliveryJob {
  orderId: string;
}

interface DecryptedPayload {
  username: string;
  password: string;
  additionalInfo?: Record<string, any>;
}

@Processor('order-delivery')
export class OrderDeliveryWorker {
  private readonly logger = new Logger(OrderDeliveryWorker.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly inventoryService: InventoryService,
  ) {}

  @Process()
  async processOrderDelivery(job: Job<OrderDeliveryJob>): Promise<void> {
    const { orderId } = job.data;
    this.logger.log(`Processing order delivery: ${orderId}`);

    try {
      const order = await this.orderRepo.findOne({
        where: { id: orderId },
        relations: { orderItems: true },
      });

      if (!order) {
        throw new Error(`Order ${orderId} not found`);
      }

      if (order.deliveredAt) {
        this.logger.warn(
          `Order ${orderId} already delivered at ${order.deliveredAt}`,
        );
        return;
      }

      const deliveryPayloads: DecryptedPayload[] = [];

      for (const orderItem of order.orderItems) {
        if (!orderItem.inventoryItemId) {
          continue;
        }
        try {
          const decrypted =
            await this.inventoryService.decryptDeliveryPayload(
              orderItem.inventoryItemId,
            );
          deliveryPayloads.push(decrypted as DecryptedPayload);
        } catch (error) {
          this.logger.error(
            `Failed to decrypt payload for inventory ${orderItem.inventoryItemId}: ${error.message}`,
          );
          throw error;
        }
      }

      await this.sendDeliveryEmail(order, deliveryPayloads);

      order.deliveredAt = new Date();
      await this.orderRepo.save(order);

      this.logger.log(`Order ${orderId} delivered successfully`);
    } catch (error) {
      this.logger.error(
        `Failed to deliver order ${orderId}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  private async sendDeliveryEmail(
    order: Order,
    payloads: DecryptedPayload[],
  ): Promise<void> {
    this.logger.log(`Sending delivery email for order ${order.id}`);

    // TODO: Integrate real EmailService in Phase 12.9
    // For now, just log the delivery info
    this.logger.debug('Delivery email content:', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      email: order.email,
      totalAmount: order.totalAmount,
      accountsDelivered: payloads.length,
    });

    // Mock email sending
    // await this.emailService.send({
    //   to: order.email,
    //   template: 'order-delivery',
    //   context: {
    //     orderNumber: order.orderNumber,
    //     totalAmount: order.totalAmount.toFixed(2),
    //     items: payloads.map((p, i) => ({
    //       index: i + 1,
    //       username: p.username,
    //       password: p.password,
    //       additionalInfo: p.additionalInfo,
    //     })),
    //   },
    // });
  }
}
