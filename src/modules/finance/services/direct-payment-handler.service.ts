import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { EntityManager, In } from 'typeorm';
import { Order } from '../../../modules/commerce/entities/order.entity';
import { OrderItem } from '../../../modules/commerce/entities/order-item.entity';
import { OrderStatus } from '../../../modules/commerce/enums/order-status.enum';
import { PaymentStatus } from '../../../modules/commerce/enums/payment-status.enum';
import { InventoryItem } from '../../../modules/inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../../modules/inventory/enums/inventory-item-status.enum';
import { money } from '../../../common/utils/money';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';
import { PaymentWebhookEvent } from '../entities/payment-webhook-event.entity';
import { ShoppingService } from '../../shopping/services/shopping.service';

export type DirectPaymentOutcome = (
  | { status: PaymentWebhookEventStatus.NEEDS_REVIEW; reason: string }
  | { status: PaymentWebhookEventStatus.PROCESSED; reason: string | null }
) & {
  /** Đẩy job queue; chỉ gọi sau khi transaction webhook đã commit. */
  postCommit?: () => Promise<void>;
};

@Injectable()
export class DirectPaymentHandler {
  private readonly logger = new Logger(DirectPaymentHandler.name);

  constructor(
    @InjectQueue('order-delivery')
    private readonly orderDeliveryQueue: Queue,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    private readonly shoppingService: ShoppingService,
  ) {}

  /**
   * Xử lý giao dịch ngân hàng khớp một đơn thanh toán trực tiếp.
   * Chạy trong transaction của webhook; job queue KHÔNG được đẩy ở đây mà
   * trả về qua `postCommit` để caller chạy sau khi transaction commit.
   * Luồng này không bao giờ cộng hay trừ bất kỳ ví nào.
   */
  async handleDirectPaymentWebhook(
    event: PaymentWebhookEvent,
    manager: EntityManager,
    paymentCode: string,
  ): Promise<DirectPaymentOutcome> {
    // Chỉ khóa hàng orders: Postgres không cho FOR UPDATE kèm LEFT JOIN.
    const order = await manager.findOne(Order, {
      where: { paymentCode },
      lock: { mode: 'pessimistic_write' },
    });

    if (!order) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'UNKNOWN_CODE',
      };
    }

    // Redelivery của cùng một sự kiện đã bị loại ở bước dedupe theo provider
    // event id, nên nhánh này chỉ thấy một khoản chuyển thứ hai thật sự và
    // cần hoàn lại cho khách.
    if (
      order.paymentStatus === PaymentStatus.PAID ||
      order.paymentStatus === PaymentStatus.REFUNDED
    ) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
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

    const items = await manager.find(OrderItem, {
      where: { orderId: order.id },
      order: { id: 'ASC' },
    });
    // Cùng thứ tự khóa với PaymentTimeoutWorker (order -> inventory theo id).
    const units =
      items.length > 0
        ? await manager.find(InventoryItem, {
            where: { orderItemId: In(items.map((item) => item.id)) },
            order: { id: 'ASC' },
            lock: { mode: 'pessimistic_write' },
          })
        : [];

    const inventoryReady =
      items.length > 0 &&
      items.every((item) => {
        const lineUnits = units.filter((unit) => unit.orderItemId === item.id);
        return (
          lineUnits.length === item.quantity &&
          lineUnits.every(
            (unit) => unit.status === InventoryItemStatus.RESERVED,
          )
        );
      });
    if (!inventoryReady) {
      return {
        status: PaymentWebhookEventStatus.NEEDS_REVIEW,
        reason: 'DIRECT_PAYMENT_INVENTORY_UNAVAILABLE',
      };
    }

    const now = new Date();
    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = now;
    order.status = OrderStatus.PROCESSING;
    await manager.save(Order, order);

    await manager.update(
      InventoryItem,
      { id: In(units.map((unit) => unit.id)) },
      { status: InventoryItemStatus.SOLD, soldAt: now, reservedUntil: null },
    );

    // Chỉ trừ đúng phần đã mua; hàng khách thêm trong lúc chờ chuyển khoản được giữ.
    await this.shoppingService.removePurchasedItems(
      manager,
      order.accountId,
      items.map((item) => ({
        productVariantId: item.productVariantId,
        quantity: item.quantity,
      })),
    );

    // Tên hiển thị công khai (animation trang chủ): không bao giờ dùng email.
    const customerName = 'Khách hàng';
    const productName = items[0].productName;
    const isGuest = false;

    this.logger.log(
      `Direct payment processed for order ${order.id}, payment code ${paymentCode}`,
    );

    return {
      status: PaymentWebhookEventStatus.PROCESSED,
      reason: null,
      postCommit: async () => {
        await this.orderDeliveryQueue.add(
          'deliver-order',
          { orderId: order.id },
          {
            attempts: 5,
            backoff: { type: 'exponential', delay: 5000 },
          },
        );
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
