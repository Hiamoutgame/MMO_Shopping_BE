import { EmailVerificationService } from '../../identity/services/email-verification.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { DirectPaymentConfig } from '../../../config/direct-payment.config';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { RedisService } from '../../../common/services/redis.service';
import {
  addMoney,
  formatMoney,
  minMoney,
  money,
  subtractMoney,
} from '../../../common/utils/money';
import { FinanceService } from '../../finance/services/finance.service';
import { SepayClientService } from '../../finance/services/sepay-client.service';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { InventoryService } from '../../inventory/services/inventory.service';
import { ShoppingService } from '../../shopping/services/shopping.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import {
  CheckoutDto,
  CheckoutDirectDto,
  ValidateVoucherDto,
} from '../dto/checkout.dto';
import { QueryOrdersDto, RefundOrderDto } from '../dto/order.dto';
import { CreateVoucherDto, UpdateVoucherDto } from '../dto/voucher.dto';
import { OrderItem } from '../entities/order-item.entity';
import { Order } from '../entities/order.entity';
import { VoucherRedemption } from '../entities/voucher-redemption.entity';
import { Voucher } from '../entities/voucher.entity';
import { DiscountType } from '../enums/discount-type.enum';
import { OrderStatus } from '../enums/order-status.enum';
import { OrderType } from '../enums/order-type.enum';
import { PaymentStatus } from '../enums/payment-status.enum';
import { PaymentMethod } from '../enums/payment-method.enum';
import { PaymentTimeoutWorker } from '../workers/payment-timeout.worker';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [
    OrderStatus.PROCESSING,
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PROCESSING]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.PARTIALLY_REFUNDED]: [],
  [OrderStatus.REFUNDED]: [],
};

@Injectable()
export class CommerceService {
  constructor(
    @InjectRepository(Voucher)
    private readonly voucherRepository: Repository<Voucher>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly dataSource: DataSource,
    private readonly shoppingService: ShoppingService,
    private readonly financeService: FinanceService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
    private readonly idempotencyService: IdempotencyService,
    private readonly sepayClientService: SepayClientService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly configService: ConfigService,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly paymentTimeoutWorker?: PaymentTimeoutWorker,
  ) {}

  async validateVoucher(accountId: string, dto: ValidateVoucherDto) {
    return this.dataSource.transaction(async (manager) => {
      if (dto.cartId) {
        await this.shoppingService.assertCartOwner(accountId, dto.cartId);
      }
      const { items } = await this.shoppingService.getCartForCheckout(
        manager,
        accountId,
      );
      const subtotal = this.calculateSubtotal(
        items.map((item) => item.inventoryItem),
      );
      const result = await this.getVoucherResult(
        manager,
        dto.code,
        accountId,
        subtotal,
        false,
      );
      return { voucher: result };
    });
  }

  async checkout(accountId: string, dto: CheckoutDto, idempotencyKey?: string) {
    if (!idempotencyKey) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Idempotency-Key header is required.',
        errorCode: 'IDEMPOTENCY_KEY_REQUIRED',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash(dto);
      const idempotency = await this.idempotencyService.begin(
        manager,
        'checkout',
        idempotencyKey,
        requestHash,
        accountId,
      );
      if (idempotency.state === 'REPLAY') {
        const orderId = (
          idempotency.record.responseBody as { order?: { id?: string } } | null
        )?.order?.id;
        if (orderId) {
          const existingOrder = await manager.getRepository(Order).findOne({
            where: { id: orderId, accountId },
          });
          if (existingOrder) {
            return {
              order: await this.serializeOrder(
                existingOrder,
                [],
                accountId,
                true,
                manager,
              ),
            };
          }
        }
        return idempotency.record.responseBody;
      }

      const { cart, items } = await this.shoppingService.getCartForCheckout(
        manager,
        accountId,
      );
      if (dto.cartId && dto.cartId !== cart.id) {
        throw new ForbiddenException(
          'Cart does not belong to current account.',
        );
      }

      const lockedItems = await this.inventoryService.lockSellableItems(
        manager,
        items.map((item) => item.inventoryItemId),
      );
      const subtotal = this.calculateSubtotal(lockedItems);
      const voucherResult = dto.voucherCode
        ? await this.getVoucherResult(
            manager,
            dto.voucherCode,
            accountId,
            subtotal,
            true,
          )
        : null;
      const discountAmount = voucherResult?.discountAmount || '0.0000';
      const totalAmount = subtractMoney(subtotal, discountAmount);

      const order = await manager.save(
        Order,
        manager.create(Order, {
          accountId,
          voucherId: voucherResult?.id || null,
          orderNumber: this.createOrderNumber(),
          orderType: OrderType.STANDARD,
          status: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.PAID,
          subtotal,
          discountAmount,
          totalAmount,
          refundedAmount: '0.0000',
          currency: 'VND',
          idempotencyKey,
        }),
      );

      const savedItems = await this.createOrderLines(
        manager,
        order.id,
        lockedItems,
        InventoryItemStatus.SOLD,
      );

      if (voucherResult) {
        await manager.save(
          VoucherRedemption,
          manager.create(VoucherRedemption, {
            voucherId: voucherResult.id,
            accountId,
            orderId: order.id,
            discountAmount,
          }),
        );
      }

      // A 100% voucher leaves nothing to pay: the ledger only records real
      // money movements (CHECK amount > 0), so a zero total writes no DEBIT.
      if (money(totalAmount).gt(0)) {
        await this.financeService.debit(manager, {
          accountId,
          amount: totalAmount,
          currency: 'VND',
          purpose: 'ORDER_PAYMENT',
          idempotencyKey: `checkout:${order.id}`,
          orderId: order.id,
          description: `Order ${order.orderNumber}`,
        });
      }
      await this.shoppingService.removePurchasedItems(
        manager,
        accountId,
        lockedItems.map((item) => item.id),
      );

      // Store redacted order metadata in idempotency_records (never persist deliveryPayload).
      const safeStoredResponse = {
        order: await this.serializeOrder(
          order,
          savedItems,
          accountId,
          false,
          manager,
        ),
      };
      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        safeStoredResponse,
      );
      return {
        order: await this.serializeOrder(
          order,
          savedItems,
          accountId,
          true,
          manager,
        ),
      };
    });
  }

  async checkoutDirect(
    accountId: string | null,
    dto: CheckoutDirectDto,
    idempotencyKey?: string,
  ) {
    const directPayment =
      this.configService.get<DirectPaymentConfig>('directPayment');
    if (directPayment && !directPayment.enabled) {
      throw new ForbiddenException({
        success: false,
        data: null,
        message: 'Direct payment is currently disabled.',
        errorCode: 'DIRECT_PAYMENT_DISABLED',
      });
    }

    if (!idempotencyKey) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Idempotency-Key header is required.',
        errorCode: 'IDEMPOTENCY_KEY_REQUIRED',
      });
    }

    if (dto.paymentMethod !== PaymentMethod.SEPAY_DIRECT) {
      throw new BadRequestException({
        success: false,
        data: null,
        message:
          'Only SEPAY_DIRECT payment method is supported for direct checkout.',
        errorCode: 'INVALID_PAYMENT_METHOD',
      });
    }

    if (!accountId && !dto.verificationToken) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Email verification required for guest checkout.',
        errorCode: 'EMAIL_VERIFICATION_REQUIRED',
      });
    }
    if (!accountId && dto.verificationToken) {
      this.emailVerificationService.validateVerificationToken(
        dto.verificationToken,
        dto.email,
      );
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash(dto);
      const idempotency = await this.idempotencyService.begin(
        manager,
        'checkout-direct',
        idempotencyKey,
        requestHash,
        accountId || dto.email,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      const effectiveAccountId = accountId || dto.email;
      const { cart, items } = await this.shoppingService.getCartForCheckout(
        manager,
        effectiveAccountId,
      );
      if (dto.cartId && dto.cartId !== cart.id) {
        throw new ForbiddenException(
          'Cart does not belong to current account.',
        );
      }

      const lockedItems = await this.inventoryService.lockSellableItems(
        manager,
        items.map((item) => item.inventoryItemId),
      );
      const subtotal = this.calculateSubtotal(lockedItems);
      const voucherResult = dto.voucherCode
        ? await this.getVoucherResult(
            manager,
            dto.voucherCode,
            effectiveAccountId,
            subtotal,
            true,
          )
        : null;
      const discountAmount = voucherResult?.discountAmount || '0.0000';
      const totalAmount = subtractMoney(subtotal, discountAmount);

      const paymentCode = this.generatePaymentCode();
      const expiresAt = new Date(
        Date.now() + (directPayment?.timeoutMinutes ?? 15) * 60 * 1000,
      );

      const order = await manager.save(
        Order,
        manager.create(Order, {
          accountId: effectiveAccountId,
          voucherId: voucherResult?.id || null,
          orderNumber: this.createOrderNumber(),
          orderType: OrderType.STANDARD,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          subtotal,
          discountAmount,
          totalAmount,
          refundedAmount: '0.0000',
          currency: 'VND',
          idempotencyKey,
          paymentMethod: dto.paymentMethod,
          paymentCode,
          expiresAt,
          email: dto.email,
        }),
      );

      await this.createOrderLines(
        manager,
        order.id,
        lockedItems,
        InventoryItemStatus.RESERVED,
        expiresAt,
      );

      if (voucherResult) {
        await manager.save(
          VoucherRedemption,
          manager.create(VoucherRedemption, {
            voucherId: voucherResult.id,
            accountId: effectiveAccountId,
            orderId: order.id,
            discountAmount,
          }),
        );
      }

      const paymentInstructions = this.sepayClientService.buildInstructions(
        paymentCode,
        totalAmount,
      );
      const pollUrl = `/api/v1/orders/${order.id}/payment-status`;

      // Controller wraps this in the API envelope: return the payload only.
      const response = {
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalAmount,
        currency: 'VND',
        paymentCode,
        expiresAt: expiresAt.toISOString(),
        qrUrl: paymentInstructions.qrImageUrl,
        pollUrl,
        bankAccount: {
          bankCode: paymentInstructions.bankCode,
          accountNumber: paymentInstructions.accountNumber,
          accountHolder: paymentInstructions.accountHolder,
          transferContent: paymentInstructions.transferContent,
        },
      };

      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );
      return response;
    });

    const { orderId, expiresAt } = result as {
      orderId?: string;
      expiresAt?: string;
    };
    if (orderId && expiresAt) {
      this.paymentTimeoutWorker?.track(orderId, new Date(expiresAt));
    }
    return result;
  }

  async listOrders(accountId: string, query: QueryOrdersDto) {
    return this.listOrdersInternal({ ...query, accountId });
  }

  async getOrder(accountId: string, id: string) {
    const order = await this.orderRepository.findOne({
      where: { id, accountId },
      relations: { items: true },
    });
    if (!order) {
      throw this.notFound('Order not found.');
    }
    return {
      order: await this.serializeOrder(order, order.items, accountId, true),
    };
  }

  async listAdminOrders(query: QueryOrdersDto) {
    return this.listOrdersInternal(query);
  }

  async getAdminOrder(id: string) {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { items: true },
    });
    if (!order) {
      throw this.notFound('Order not found.');
    }
    return {
      order: await this.serializeOrder(order, order.items, null, false),
    };
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    if (
      status === OrderStatus.REFUNDED ||
      status === OrderStatus.PARTIALLY_REFUNDED
    ) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Refund statuses must be updated via the /refund endpoint.',
        errorCode: 'ORDER_STATUS_TRANSITION_NOT_ALLOWED',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw this.notFound('Order not found.');
      }

      const allowed = ALLOWED_ORDER_STATUS_TRANSITIONS[order.status] ?? [];
      if (order.status !== status && !allowed.includes(status)) {
        throw new ConflictException({
          success: false,
          data: null,
          message: `Cannot transition order status from ${order.status} to ${status}.`,
          errorCode: 'ORDER_STATUS_TRANSITION_NOT_ALLOWED',
        });
      }

      const before = {
        status: order.status,
        paymentStatus: order.paymentStatus,
        deliveredAt: order.deliveredAt ?? null,
      };

      const items = await manager.find(OrderItem, {
        where: { orderId: order.id },
        order: { id: 'ASC' },
      });

      if (
        order.status === OrderStatus.PENDING &&
        status === OrderStatus.CANCELLED
      ) {
        await this.inventoryService.releaseReservedForOrderItems(
          manager,
          items.map((item) => item.id),
        );
      }

      if (
        status === OrderStatus.COMPLETED &&
        order.paymentStatus === PaymentStatus.PAID &&
        !order.deliveredAt
      ) {
        order.deliveredAt = new Date();
      }

      order.status = status;
      const saved = await manager.save(Order, order);

      const after = {
        status: saved.status,
        paymentStatus: saved.paymentStatus,
        deliveredAt: saved.deliveredAt ?? null,
      };

      await this.auditService.log({
        adminAccountId,
        action: 'ORDER_STATUS_UPDATE',
        targetType: 'Order',
        targetId: id,
        metadata: { before, after },
        ipAddress,
        manager,
      });

      return {
        order: await this.serializeOrder(
          saved,
          items,
          null,
          false,
          manager,
          true,
        ),
      };
    });
  }

  async refundOrder(
    id: string,
    dto: RefundOrderDto,
    idempotencyKey: string | undefined,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Idempotency-Key header is required.');
    }

    return this.dataSource.transaction(async (manager) => {
      // The order id is part of the request: reusing a key for another order
      // is a conflict, not a replay of the first order's refund (BUG-013).
      const requestHash = this.idempotencyService.hash({ orderId: id, ...dto });
      const idempotency = await this.idempotencyService.begin(
        manager,
        'refund',
        idempotencyKey,
        requestHash,
        null,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      const order = await manager.findOne(Order, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw this.notFound('Order not found.');
      }
      if (order.paymentStatus !== PaymentStatus.PAID) {
        throw new BadRequestException('Order is not refundable.');
      }

      const remaining = money(order.totalAmount).minus(order.refundedAmount);
      const refundAmount = dto.amount ? money(dto.amount) : remaining;
      if (refundAmount.lte(0) || refundAmount.gt(remaining)) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Refund amount exceeds refundable balance.',
          errorCode: 'INVALID_REFUND_AMOUNT',
        });
      }

      const reason = dto.reason?.trim() || null;
      const bankReference = dto.bankReference?.trim() || null;
      // Admin already sent the money at the bank; this only records it.
      // No wallet is credited, whatever the order was paid with.
      if (!reason || !bankReference) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'reason and bankReference are required to record a refund.',
          errorCode: 'MANUAL_REFUND_DETAILS_REQUIRED',
        });
      }

      order.refundedAmount = addMoney(order.refundedAmount, refundAmount);
      const fullyRefunded = money(order.refundedAmount).eq(order.totalAmount);
      order.status = fullyRefunded
        ? OrderStatus.REFUNDED
        : OrderStatus.PARTIALLY_REFUNDED;
      order.paymentStatus = fullyRefunded
        ? PaymentStatus.REFUNDED
        : PaymentStatus.PAID;
      await manager.save(Order, order);
      await this.auditService.log({
        adminAccountId,
        action: 'ORDER_REFUND',
        targetType: 'Order',
        targetId: order.id,
        metadata: {
          amount: formatMoney(refundAmount),
          fullyRefunded,
          method: 'MANUAL_BANK_TRANSFER',
          reason,
          bankReference,
        },
        ipAddress,
        manager,
      });

      const response = {
        order: await this.serializeOrder(order, [], null, false, manager),
      };
      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );
      return response;
    });
  }

  async listVouchers(query: QueryOrdersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const [items, total] = await this.voucherRepository.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return this.paginated(
      items.map((item) => this.serializeVoucher(item)),
      total,
      page,
      pageSize,
    );
  }

  async createVoucher(
    dto: CreateVoucherDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    this.assertVoucherDto(dto);
    const voucher = await this.voucherRepository.save(
      this.voucherRepository.create({
        ...dto,
        code: dto.code.toUpperCase(),
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        isActive: dto.isActive ?? true,
        perAccountLimit: dto.perAccountLimit ?? 1,
        minimumOrderAmount: dto.minimumOrderAmount || null,
        maximumDiscountAmount: dto.maximumDiscountAmount || null,
      }),
    );
    await this.auditService.log({
      adminAccountId,
      action: 'VOUCHER_CREATE',
      targetType: 'Voucher',
      targetId: voucher.id,
      metadata: this.serializeVoucher(voucher),
      ipAddress,
    });
    return { voucher: this.serializeVoucher(voucher) };
  }

  async getVoucher(id: string) {
    const voucher = await this.voucherRepository.findOne({ where: { id } });
    if (!voucher) {
      throw this.notFound('Voucher not found.');
    }
    return { voucher: this.serializeVoucher(voucher) };
  }

  async updateVoucher(
    id: string,
    dto: UpdateVoucherDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const voucher = await this.voucherRepository.findOne({ where: { id } });
    if (!voucher) {
      throw this.notFound('Voucher not found.');
    }
    Object.assign(voucher, {
      ...dto,
      code: dto.code ? dto.code.toUpperCase() : voucher.code,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : voucher.startsAt,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : voucher.endsAt,
      minimumOrderAmount:
        dto.minimumOrderAmount !== undefined
          ? dto.minimumOrderAmount
          : voucher.minimumOrderAmount,
      maximumDiscountAmount:
        dto.maximumDiscountAmount !== undefined
          ? dto.maximumDiscountAmount
          : voucher.maximumDiscountAmount,
    });
    this.assertVoucherDto(voucher);
    const saved = await this.voucherRepository.save(voucher);
    await this.auditService.log({
      adminAccountId,
      action: 'VOUCHER_UPDATE',
      targetType: 'Voucher',
      targetId: id,
      metadata: this.serializeVoucher(saved),
      ipAddress,
    });
    return { voucher: this.serializeVoucher(saved) };
  }

  async deleteVoucher(id: string, adminAccountId: string, ipAddress?: string) {
    const voucher = await this.voucherRepository.findOne({ where: { id } });
    if (!voucher) {
      throw this.notFound('Voucher not found.');
    }
    await this.voucherRepository.softDelete(id);
    await this.auditService.log({
      adminAccountId,
      action: 'VOUCHER_DELETE',
      targetType: 'Voucher',
      targetId: id,
      ipAddress,
    });
    return { deleted: true };
  }

  private async getVoucherResult(
    manager: EntityManager,
    code: string,
    accountId: string,
    subtotal: string,
    consume: boolean,
  ) {
    const voucher = await manager.findOne(Voucher, {
      where: { code: code.toUpperCase(), isActive: true },
      lock: consume ? { mode: 'pessimistic_write' } : undefined,
    });
    if (!voucher) {
      throw this.notFound('Voucher not found.');
    }
    if (
      voucher.applicableRoles?.length &&
      !voucher.applicableRoles.includes('USER')
    ) {
      throw new BadRequestException('Voucher is not available to customers.');
    }
    const now = new Date();
    if (now < voucher.startsAt || now > voucher.endsAt) {
      throw new BadRequestException('Voucher is not active now.');
    }
    if (
      voucher.minimumOrderAmount &&
      money(subtotal).lt(voucher.minimumOrderAmount)
    ) {
      throw new BadRequestException('Order does not meet voucher minimum.');
    }
    if (voucher.usedCount >= voucher.usageLimit) {
      throw new ConflictException('Voucher usage limit reached.');
    }
    const accountUsage = await manager.count(VoucherRedemption, {
      where: { voucherId: voucher.id, accountId },
    });
    if (accountUsage >= voucher.perAccountLimit) {
      throw new ConflictException('Voucher account limit reached.');
    }

    const rawDiscount =
      voucher.discountType === DiscountType.PERCENTAGE
        ? money(subtotal).times(voucher.discountValue).div(100)
        : money(voucher.discountValue);
    const capped = voucher.maximumDiscountAmount
      ? minMoney(rawDiscount, voucher.maximumDiscountAmount)
      : formatMoney(rawDiscount);
    const discountAmount = minMoney(capped, subtotal);

    if (consume) {
      voucher.usedCount += 1;
      await manager.save(Voucher, voucher);
    }

    return {
      id: voucher.id,
      code: voucher.code,
      discountType: voucher.discountType,
      discountValue: voucher.discountValue,
      discountAmount,
      subtotal,
      totalAmount: subtractMoney(subtotal, discountAmount),
    };
  }

  /** Tổng tiền = tổng giá từng tài khoản (decimal string, không dùng float). */
  private calculateSubtotal(items: { price: string }[]) {
    return items.reduce((sum, item) => addMoney(sum, item.price), '0.0000');
  }

  /**
   * Một OrderItem mỗi tài khoản (quantity 1). Tài khoản đã khóa bởi
   * lockSellableItems; ví -> SOLD, QR -> RESERVED tới reservedUntil.
   */
  private async createOrderLines(
    manager: EntityManager,
    orderId: string,
    lockedItems: InventoryItem[],
    status: InventoryItemStatus.RESERVED | InventoryItemStatus.SOLD,
    reservedUntil?: Date,
  ): Promise<OrderItem[]> {
    const lines: OrderItem[] = [];
    for (const item of lockedItems) {
      const warrantyDays = item.product.warrantyDurationDays;
      const line = await manager.save(
        OrderItem,
        manager.create(OrderItem, {
          orderId,
          productId: item.productId,
          productName: item.product.name,
          variantName: null,
          sku: null,
          unitPrice: formatMoney(item.price),
          quantity: 1,
          totalAmount: formatMoney(item.price),
          warrantyExpiresAt: warrantyDays
            ? new Date(Date.now() + warrantyDays * 86400000)
            : null,
        }),
      );
      await this.inventoryService.assignToOrderItem(
        manager,
        item,
        line.id,
        status,
        reservedUntil,
      );
      lines.push(line);
    }
    return lines;
  }

  private async listOrdersInternal(query: QueryOrdersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.orderRepository
      .createQueryBuilder('order')
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (query.accountId) {
      const accountFilter = query.accountId.trim();
      if (UUID_REGEX.test(accountFilter)) {
        qb.andWhere('order.accountId = :accountId', {
          accountId: accountFilter,
        });
      } else if (accountFilter) {
        qb.andWhere('order.email ILIKE :accountEmail', {
          accountEmail: `%${accountFilter}%`,
        });
      }
    }
    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }
    if (query.paymentStatus) {
      qb.andWhere('order.paymentStatus = :paymentStatus', {
        paymentStatus: query.paymentStatus,
      });
    }
    if (query.paymentMethod) {
      qb.andWhere('order.paymentMethod = :paymentMethod', {
        paymentMethod: query.paymentMethod,
      });
    }
    if (query.search) {
      const search = `%${query.search}%`;
      qb.andWhere(
        '(order.orderNumber ILIKE :search OR order.email ILIKE :search OR order.paymentCode ILIKE :search)',
        { search },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    const orderIds = items.map((item) => item.id);
    const allOrderItems =
      orderIds.length > 0
        ? await this.orderItemRepository.find({
            where: { orderId: In(orderIds) },
          })
        : [];
    const itemsByOrderId = new Map<string, OrderItem[]>();
    for (const oi of allOrderItems) {
      const list = itemsByOrderId.get(oi.orderId) ?? [];
      list.push(oi);
      itemsByOrderId.set(oi.orderId, list);
    }

    return this.paginated(
      await Promise.all(
        items.map((item) =>
          this.serializeOrder(
            item,
            itemsByOrderId.get(item.id) ?? [],
            null,
            false,
            undefined,
            true,
          ),
        ),
      ),
      total,
      page,
      pageSize,
    );
  }

  private async serializeOrder(
    order: Order,
    items: OrderItem[],
    ownerAccountId: string | null,
    includeDelivery: boolean,
    manager?: EntityManager,
    itemsPreloaded = false,
  ) {
    const orderItems =
      itemsPreloaded || items.length > 0
        ? items
        : await (manager || this.dataSource).getRepository(OrderItem).find({
            where: { orderId: order.id },
          });
    const responseItems: Record<string, unknown>[] = [];
    for (const item of orderItems) {
      const delivery =
        includeDelivery &&
        ownerAccountId === order.accountId &&
        order.paymentStatus === PaymentStatus.PAID &&
        [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED].includes(
          order.status,
        )
          ? await this.deliveryForOrderItem(item.id, manager)
          : undefined;
      responseItems.push({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        variantName: item.variantName,
        sku: item.sku,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        totalAmount: item.totalAmount,
        warrantyExpiresAt: item.warrantyExpiresAt,
        ...(delivery !== undefined ? { deliveryPayload: delivery } : {}),
      });
    }
    return {
      id: order.id,
      accountId: order.accountId,
      voucherId: order.voucherId,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod ?? null,
      paymentCode: order.paymentCode ?? null,
      email: order.email ?? null,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      totalAmount: order.totalAmount,
      refundedAmount: order.refundedAmount,
      currency: order.currency,
      placedAt: order.placedAt,
      paidAt: order.paidAt ?? null,
      deliveredAt: order.deliveredAt ?? null,
      expiresAt: order.expiresAt ?? null,
      items: responseItems,
    };
  }

  private async deliveryForOrderItem(
    orderItemId: string,
    manager?: EntityManager,
  ) {
    const repository = (manager || this.dataSource).getRepository(
      InventoryItem,
    );
    const inventory = await repository.find({
      where: { orderItemId },
      order: { soldAt: 'ASC' },
    });
    return inventory.map((item) =>
      this.inventoryService.decryptDeliveryPayload(item),
    );
  }

  private serializeVoucher(voucher: Voucher) {
    return {
      id: voucher.id,
      code: voucher.code,
      name: voucher.name,
      discountType: voucher.discountType,
      discountValue: voucher.discountValue,
      minimumOrderAmount: voucher.minimumOrderAmount,
      maximumDiscountAmount: voucher.maximumDiscountAmount,
      usageLimit: voucher.usageLimit,
      perAccountLimit: voucher.perAccountLimit,
      usedCount: voucher.usedCount,
      startsAt: voucher.startsAt,
      endsAt: voucher.endsAt,
      isActive: voucher.isActive,
      createdAt: voucher.createdAt,
      updatedAt: voucher.updatedAt,
    };
  }

  private assertVoucherDto(dto: {
    discountType: DiscountType;
    discountValue: string;
    startsAt: Date | string;
    endsAt: Date | string;
  }) {
    if (
      dto.discountType === DiscountType.PERCENTAGE &&
      money(dto.discountValue).gt(100)
    ) {
      throw new BadRequestException('Percentage voucher cannot exceed 100.');
    }
    if (new Date(dto.endsAt) <= new Date(dto.startsAt)) {
      throw new BadRequestException('Voucher endsAt must be after startsAt.');
    }
  }

  private createOrderNumber() {
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `ORD${Date.now()}${suffix}`.slice(0, 32);
  }

  private generatePaymentCode(): string {
    return this.sepayClientService.generatePaymentCode();
  }

  private paginated<T>(
    items: T[],
    total: number,
    page: number,
    pageSize: number,
  ) {
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getPaymentStatus(
    orderId: string,
    accountId: string | null,
    paymentCode?: string,
  ): Promise<{
    orderId: string;
    paymentStatus: string;
    orderStatus: string;
    paidAt?: Date;
    expiresAt?: Date;
    remainingSeconds?: number;
  }> {
    const cacheKey = `payment-status:${orderId}`;
    const cached = await this.getCachedPaymentStatus(cacheKey);
    if (cached) {
      const isOwner = Boolean(accountId && cached.accountId === accountId);
      const hasPaymentCode = Boolean(
        paymentCode && cached.paymentCode === paymentCode,
      );
      if (!isOwner && !hasPaymentCode) {
        throw new ForbiddenException('Access denied');
      }
      return cached.payload;
    }

    const order = await this.orderRepository.findOne({
      where: { id: orderId },
    });

    if (!order) {
      throw this.notFound('Order not found');
    }

    const isOwner = Boolean(accountId && order.accountId === accountId);
    const hasPaymentCode = Boolean(
      paymentCode && order.paymentCode === paymentCode,
    );

    if (!isOwner && !hasPaymentCode) {
      throw new ForbiddenException('Access denied');
    }

    const result: {
      orderId: string;
      paymentStatus: string;
      orderStatus: string;
      paidAt?: Date;
      expiresAt?: Date;
      remainingSeconds?: number;
    } = {
      orderId: order.id,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
    };

    if (order.paidAt) {
      result.paidAt = order.paidAt;
    }

    if (order.expiresAt) {
      result.expiresAt = order.expiresAt;
      const now = new Date();
      const remaining = Math.max(
        0,
        Math.floor((order.expiresAt.getTime() - now.getTime()) / 1000),
      );
      result.remainingSeconds = remaining;
    }

    await this.cachePaymentStatus(cacheKey, {
      accountId: order.accountId ?? null,
      paymentCode: order.paymentCode ?? null,
      payload: result,
    });

    return result;
  }

  private async getCachedPaymentStatus(key: string): Promise<{
    accountId: string | null;
    paymentCode: string | null;
    payload: {
      orderId: string;
      paymentStatus: string;
      orderStatus: string;
      paidAt?: Date;
      expiresAt?: Date;
      remainingSeconds?: number;
    };
  } | null> {
    if (!this.redisService) {
      return null;
    }
    try {
      const raw = await this.redisService.get(key);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as {
        accountId: string | null;
        paymentCode: string | null;
        payload: {
          orderId: string;
          paymentStatus: string;
          orderStatus: string;
          paidAt?: string | Date;
          expiresAt?: string | Date;
          remainingSeconds?: number;
        };
      };
      if (parsed.payload.paidAt) {
        parsed.payload.paidAt = new Date(parsed.payload.paidAt);
      }
      if (parsed.payload.expiresAt) {
        parsed.payload.expiresAt = new Date(parsed.payload.expiresAt);
      }
      return parsed as {
        accountId: string | null;
        paymentCode: string | null;
        payload: {
          orderId: string;
          paymentStatus: string;
          orderStatus: string;
          paidAt?: Date;
          expiresAt?: Date;
          remainingSeconds?: number;
        };
      };
    } catch {
      return null;
    }
  }

  private async cachePaymentStatus(
    key: string,
    data: {
      accountId: string | null;
      paymentCode: string | null;
      payload: {
        orderId: string;
        paymentStatus: string;
        orderStatus: string;
        paidAt?: Date;
        expiresAt?: Date;
        remainingSeconds?: number;
      };
    },
  ): Promise<void> {
    if (!this.redisService) {
      return;
    }
    try {
      await this.redisService.set(key, JSON.stringify(data), 5);
    } catch {
      // Cache failure should not block payment status polling.
    }
  }

  private notFound(message: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message,
      errorCode: 'NOT_FOUND',
    });
  }
}
