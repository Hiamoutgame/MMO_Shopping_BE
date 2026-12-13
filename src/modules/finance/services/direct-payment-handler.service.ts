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
import { money } from '../../../common/utils/money';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';
import { PaymentWebhookEvent } from '../entities/payment-webhook-event.entity';
import { FinanceService } from './finance.service';

export type DirectPaymentOutcome = (
  | { status: PaymentWebhookEventStatus.IGNORED; reason: string }
  | { status: PaymentWebhookEventStatus.NEEDS_REVIEW; reason: string }
  | { status: PaymentWebhookEventStatus.PROCESSED; reason: string | null }
) & {
  walletTransactionId?: string;
  /** Đẩy job queue; chỉ gọi sau khi transaction webhook đã commit. */
  postCommit?: () => Promise<void>;
};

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

  /**
   * Xử lý giao dịch ngân hàng khớp một đơn thanh toán trực tiếp.
   * Chạy trong transaction của webhook; job queue KHÔNG được đẩy ở đây mà
   * trả về qua `postCommit` để caller chạy sau khi transaction commit.
   */
  async handleDirectPaymentWebhook(
    event: PaymentWebhookEvent,
    manager: EntityManager,
    paymentCode: string,
  ): Promise<DirectPaymentOutcome> {
    const order = await manager.findOne(Order, {
      where: { paymentCode },
      relations: {
        items: {
          inventoryItem: true,
          product: true,
        },
      },
      lock: { mode: 'pessimistic_write' },
    });

    if (!order) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'UNKNOWN_CODE',
      };
    }

    if (order.paymentStatus === PaymentStatus.PAID) {
      return {
        status: PaymentWebhookEventStatus.IGNORED,
        reason: 'DIRECT_PAYMENT_ALREADY_PROCESSED',
      };
    }

    const expired = Boolean(order.expiresAt && order.expiresAt < new Date());
    if (
      order.paymentStatus !== PaymentStatus.PENDING ||
      order.status === OrderStatus.CANCELLED ||
      expired
    ) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'DIRECT_PAYMENT_LATE',
      };
    }

    const orderAmount = order.totalAmount;
    if (!money(event.amount).eq(orderAmount)) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'DIRECT_PAYMENT_AMOUNT_MISMATCH',
      };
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
      await manager.update(InventoryItem, inventoryIds, {
        status: InventoryItemStatus.SOLD,
      });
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

    const customerName = order.email || 'Unknown Customer';
    const productName =
      order.items[0]?.product?.name || order.items[0]?.productName || 'Product';
    const isGuest = !order.accountId;

    this.logger.log(
      `Direct payment processed for order ${order.id}, payment code ${paymentCode}`,
    );

    return {
      status: PaymentWebhookEventStatus.PROCESSED,
      reason: null,
      walletTransactionId: shopWalletTx.id,
      postCommit: async () => {
        await this.orderDeliveryQueue.add('deliver-order', {
          orderId: order.id,
        });
        await this.notificationQueue.add('push-loop-animation', {
          customerName,
          productName,
          amount: orderAmount,
          currency: 'VND',
          isGuest,
        });
      },
    };
  }
}
