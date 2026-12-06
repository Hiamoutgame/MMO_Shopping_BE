import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Order } from '../../../modules/commerce/entities/order.entity';
import { OrderStatus } from '../../../modules/commerce/enums/order-status.enum';
import { PaymentStatus } from '../../../modules/commerce/enums/payment-status.enum';
import { InventoryItem } from '../../../modules/inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../../modules/inventory/enums/inventory-item-status.enum';
import { WalletTransaction } from '../entities/wallet-transaction.entity';
import { PaymentWebhookEvent } from '../entities/payment-webhook-event.entity';
import { FinanceService } from './finance.service';
import { LoopAnimationData } from '../../../modules/notification/services/notification/notification.service';

@Injectable()
export class DirectPaymentHandler {
  private readonly logger = new Logger(DirectPaymentHandler.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
    @InjectQueue('order-delivery')
    private readonly orderDeliveryQueue: Queue,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    private readonly dataSource: DataSource,
    private readonly financeService: FinanceService,
  ) {}

  async handleDirectPaymentWebhook(
    event: PaymentWebhookEvent,
    manager: EntityManager,
  ): Promise<{ order: Order; walletTransaction: WalletTransaction } | null> {
    if (!event.paymentCode) {
      throw new Error('Payment code is required for direct payment');
    }

    const order = await manager.findOne(Order, {
      where: { paymentCode: event.paymentCode },
      relations: { 
        items: { 
          inventoryItem: true, 
          product: true 
        } 
      },
      lock: { mode: 'pessimistic_write' },
    });

    if (!order) {
      throw new Error(
        `Order not found for payment code: ${event.paymentCode}`,
      );
    }

    if (order.paymentStatus !== PaymentStatus.PENDING) {
      this.logger.warn(
        `Order ${order.id} payment status is ${order.paymentStatus}, skipping`,
      );
      return null;
    }

    const orderAmount = order.totalAmount;
    if (event.amount !== orderAmount) {
      throw new Error(
        `Amount mismatch: webhook ${event.amount} vs order ${orderAmount}`,
      );
    }

    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = new Date();
    order.status = OrderStatus.PROCESSING;
    order.orderStatus = OrderStatus.PROCESSING;
    await manager.save(Order, order);

    const inventoryIds = order.items
      .filter((item) => item.inventoryItemId)
      .map((item) => item.inventoryItemId);

    if (inventoryIds.length > 0) {
      await manager.update(
        InventoryItem,
        inventoryIds,
        { status: InventoryItemStatus.SOLD },
      );
    }

    const shopWalletTx = await this.financeService.credit(manager, {
      accountId: order.shopId || order.accountId,
      amount: orderAmount,
      currency: 'VND',
      purpose: 'SALE',
      idempotencyKey: `order-sale:${order.id}`,
      orderId: order.id,
      description: `Payment for order ${order.id}`,
    });

    await this.orderDeliveryQueue.add('deliver-order', {
      orderId: order.id,
    });

    const customerName = order.email || 'Unknown Customer';
    const productName =
      order.items[0]?.product?.name || order.items[0]?.productName || 'Product';

    await this.notificationQueue.add('push-loop-animation', {
      customerName,
      productName,
      amount: orderAmount,
      currency: 'VND',
      isGuest: !order.accountId,
    } as LoopAnimationData);

    this.logger.log(
      `Direct payment processed for order ${order.id}, payment code ${event.paymentCode}`,
    );

    return { order, walletTransaction: shopWalletTx };
  }

  isDirectPaymentCode(paymentCode: string): boolean {
    return paymentCode.startsWith('DP');
  }
}
