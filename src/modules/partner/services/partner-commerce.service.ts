import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { formatMoney } from '../../../common/utils/money';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { Order } from '../../commerce/entities/order.entity';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { OrderType } from '../../commerce/enums/order-type.enum';
import { PaymentMethod } from '../../commerce/enums/payment-method.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { FinanceService } from '../../finance/services/finance.service';
import { Account } from '../../identity/entities/account.entity';
import { AccountStatus } from '../../identity/enums/account-status.enum';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { InventoryService } from '../../inventory/services/inventory.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { PartnerAuthContext } from '../decorators/require-partner-scope.decorator';
import {
  CreatePartnerOrderDto,
  QueryPartnerInventoryDto,
  QueryPartnerOrdersDto,
  QueryPartnerProductsDto,
} from '../dto/partner-commerce.dto';
import { PartnerAccess } from '../entities/partner-access.entity';
import { PartnerApiKey } from '../entities/partner-api-key.entity';
import { PartnerScope } from '../enums/partner-scope.enum';

@Injectable()
export class PartnerCommerceService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepository: Repository<InventoryItem>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly dataSource: DataSource,
    private readonly inventoryService: InventoryService,
    private readonly financeService: FinanceService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  async listProducts(query: QueryPartnerProductsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const search = query.search?.trim();

    const base = () => {
      const qb = this.inventoryItemRepository
        .createQueryBuilder('item')
        .innerJoin('item.product', 'product')
        .where('item.status = :itemStatus', {
          itemStatus: InventoryItemStatus.AVAILABLE,
        })
        .andWhere('item.price > 0')
        .andWhere('cardinality(item.preview_images) >= 1')
        .andWhere('product.status = :productStatus', {
          productStatus: ProductStatus.ACTIVE,
        })
        .andWhere('product.slug NOT LIKE :buffPrefix', {
          buffPrefix: 'buff-%',
        });
      if (search) {
        qb.andWhere(
          '(product.name ILIKE :search OR product.slug ILIKE :search)',
          {
            search: `%${search}%`,
          },
        );
      }
      return qb;
    };

    const totalRow = await base()
      .select('COUNT(DISTINCT item.productId)', 'cnt')
      .getRawOne<{ cnt: string }>();
    const total = Number(totalRow?.cnt) || 0;

    const rows = await base()
      .select('product.id', 'id')
      .addSelect('product.name', 'name')
      .addSelect('product.slug', 'slug')
      .addSelect('product.description', 'description')
      .addSelect('product.images', 'images')
      .addSelect('product.warrantyDurationDays', 'warrantyDurationDays')
      .addSelect('MIN(item.price)', 'minPrice')
      .addSelect('COUNT(item.id)', 'availableCount')
      .groupBy('product.id')
      .orderBy('product.createdAt', 'DESC')
      .offset((page - 1) * pageSize)
      .limit(pageSize)
      .getRawMany<{
        id: string;
        name: string;
        slug: string;
        description: string | null;
        images: string[] | null;
        warrantyDurationDays: number | null;
        minPrice: string;
        availableCount: string;
      }>();

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description ?? null,
        images: row.images ?? [],
        warrantyDurationDays: row.warrantyDurationDays ?? null,
        currency: 'VND',
        minPrice: formatMoney(row.minPrice),
        availableCount: Number(row.availableCount) || 0,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async listAvailableInventory(query: QueryPartnerInventoryDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.inventoryItemRepository
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.product', 'product')
      .where('item.status = :itemStatus', {
        itemStatus: InventoryItemStatus.AVAILABLE,
      })
      .andWhere('item.price > 0')
      .andWhere('cardinality(item.preview_images) >= 1')
      .andWhere('product.status = :productStatus', {
        productStatus: ProductStatus.ACTIVE,
      })
      .andWhere('product.slug NOT LIKE :buffPrefix', { buffPrefix: 'buff-%' })
      .orderBy('item.createdAt', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.productId) {
      qb.andWhere('item.productId = :productId', {
        productId: query.productId,
      });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        productSlug: item.product.slug,
        price: formatMoney(item.price),
        currency: 'VND',
        warrantyDurationDays: item.product.warrantyDurationDays ?? null,
        publicMetadata: item.publicMetadata,
        previewImages: item.previewImages ?? [],
        createdAt: item.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async createOrder(
    auth: PartnerAuthContext,
    dto: CreatePartnerOrderDto,
    idempotencyKey?: string,
  ) {
    const trimmedKey = idempotencyKey?.trim();
    if (!trimmedKey || trimmedKey.length < 8 || trimmedKey.length > 120) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Idempotency-Key header (8-120 characters) is required.',
        errorCode: 'INVALID_IDEMPOTENCY_KEY',
      });
    }

    const partnerReference = dto.partnerReference?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash({
        inventoryItemId: dto.inventoryItemId,
        partnerReference,
      });

      const idempotency = await this.idempotencyService.begin(
        manager,
        `partner-checkout:${auth.accountId}`,
        trimmedKey,
        requestHash,
        auth.accountId,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      // Lock order: Account -> PartnerAccess -> PartnerApiKey
      const account = await manager.findOne(Account, {
        where: { id: auth.accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account || account.status !== AccountStatus.ACTIVE) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner account is inactive.',
          errorCode: 'ACCOUNT_INACTIVE',
        });
      }

      const access = await manager.findOne(PartnerAccess, {
        where: { accountId: auth.accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !access ||
        !access.enabled ||
        !(access.allowedScopes ?? []).includes(PartnerScope.ORDERS_WRITE)
      ) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message:
            'Partner API access is disabled or lacks orders:write scope.',
          errorCode: 'PARTNER_ACCESS_DISABLED',
        });
      }

      const apiKey = await manager.findOne(PartnerApiKey, {
        where: { id: auth.apiKeyId, accountId: auth.accountId },
        lock: { mode: 'pessimistic_write' },
      });
      const now = new Date();
      if (
        !apiKey ||
        !apiKey.isActive ||
        apiKey.revokedAt ||
        (apiKey.expiresAt && apiKey.expiresAt <= now)
      ) {
        throw new UnauthorizedException({
          success: false,
          data: null,
          message: 'Partner API key is no longer active.',
          errorCode: 'REVOKED_API_KEY',
        });
      }
      if (!(apiKey.scopes ?? []).includes(PartnerScope.ORDERS_WRITE)) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Insufficient partner scope: orders:write',
          errorCode: 'INSUFFICIENT_SCOPE',
        });
      }

      if (partnerReference) {
        const duplicate = await manager.findOne(Order, {
          where: {
            accountId: auth.accountId,
            partnerReference,
          },
        });
        if (duplicate) {
          throw new ConflictException({
            success: false,
            data: null,
            message: 'Duplicate partnerReference for this partner account.',
            errorCode: 'DUPLICATE_PARTNER_REFERENCE',
          });
        }
      }

      const [item] = await this.inventoryService.lockSellableItems(manager, [
        dto.inventoryItemId,
      ]);
      const product = item.product;

      const unitPrice = formatMoney(item.price);
      const subtotal = unitPrice;
      const discountAmount = '0.0000';
      const totalAmount = subtotal;

      const order = await manager.save(
        Order,
        manager.create(Order, {
          accountId: auth.accountId,
          voucherId: null,
          orderNumber: this.createOrderNumber(),
          orderType: OrderType.STANDARD,
          status: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.WALLET,
          subtotal,
          discountAmount,
          totalAmount,
          refundedAmount: '0.0000',
          currency: 'VND',
          idempotencyKey: null,
          paidAt: now,
          deliveredAt: now,
          partnerApiKeyId: auth.apiKeyId,
          partnerReference,
        }),
      );

      const orderItem = await manager.save(
        OrderItem,
        manager.create(OrderItem, {
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          variantName: null,
          sku: null,
          unitPrice,
          quantity: 1,
          totalAmount: subtotal,
          warrantyExpiresAt: product.warrantyDurationDays
            ? new Date(now.getTime() + product.warrantyDurationDays * 86400000)
            : null,
        }),
      );

      await this.inventoryService.assignToOrderItem(
        manager,
        item,
        orderItem.id,
        InventoryItemStatus.SOLD,
      );

      await this.financeService.debit(manager, {
        accountId: auth.accountId,
        amount: totalAmount,
        currency: 'VND',
        purpose: 'PARTNER_ORDER_PAYMENT',
        idempotencyKey: `partner-order:${order.id}`,
        orderId: order.id,
        description: `Partner Order ${order.orderNumber}`,
        refType: 'PartnerApiKey',
        refId: auth.apiKeyId,
      });

      const response = {
        order: this.serializeOrder(order, [orderItem]),
      };

      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );

      return response;
    });
  }

  async listOrders(accountId: string, query: QueryPartnerOrdersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.orderRepository
      .createQueryBuilder('ord')
      .where('ord.accountId = :accountId', { accountId })
      .andWhere('ord.partnerApiKeyId IS NOT NULL')
      .orderBy('ord.placedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.status) {
      qb.andWhere('ord.status = :status', { status: query.status });
    }
    if (query.partnerReference?.trim()) {
      qb.andWhere('ord.partnerReference = :partnerReference', {
        partnerReference: query.partnerReference.trim(),
      });
    }

    const [orders, total] = await qb.getManyAndCount();
    const orderIds = orders.map((order) => order.id);
    const items =
      orderIds.length > 0
        ? await this.orderItemRepository.find({
            where: { orderId: In(orderIds) },
          })
        : [];
    const itemMap = new Map<string, OrderItem[]>();
    for (const item of items) {
      const list = itemMap.get(item.orderId) ?? [];
      list.push(item);
      itemMap.set(item.orderId, list);
    }

    return {
      items: orders.map((order) =>
        this.serializeOrder(order, itemMap.get(order.id) ?? []),
      ),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getOrder(accountId: string, orderId: string) {
    const order = await this.orderRepository.findOne({
      where: {
        id: orderId,
        accountId,
        partnerApiKeyId: Not(IsNull()),
      },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Partner order not found.',
        errorCode: 'NOT_FOUND',
      });
    }

    return {
      order: this.serializeOrder(order, order.items ?? []),
    };
  }

  async getOrderDelivery(accountId: string, orderId: string) {
    const order = await this.orderRepository.findOne({
      where: {
        id: orderId,
        accountId,
        partnerApiKeyId: Not(IsNull()),
      },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Partner order not found.',
        errorCode: 'NOT_FOUND',
      });
    }

    if (
      order.paymentStatus !== PaymentStatus.PAID ||
      order.status !== OrderStatus.COMPLETED
    ) {
      throw new ConflictException({
        success: false,
        data: null,
        message:
          'Order delivery is not available in current order or payment status.',
        errorCode: 'ORDER_NOT_DELIVERABLE',
      });
    }

    const orderItems = order.items ?? [];
    const orderItemIds = orderItems.map((item) => item.id);
    const inventoryItems =
      orderItemIds.length > 0
        ? await this.inventoryItemRepository.find({
            where: {
              orderItemId: In(orderItemIds),
              status: InventoryItemStatus.SOLD,
            },
            order: { soldAt: 'ASC' },
          })
        : [];

    const deliveryByOrderItemId = new Map<string, unknown[]>();
    for (const invItem of inventoryItems) {
      if (!invItem.orderItemId) {
        continue;
      }
      const list = deliveryByOrderItemId.get(invItem.orderItemId) ?? [];
      list.push(this.inventoryService.decryptDeliveryPayload(invItem));
      deliveryByOrderItemId.set(invItem.orderItemId, list);
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      deliveredAt: order.deliveredAt ?? null,
      items: orderItems.map((item) => ({
        orderItemId: item.id,
        productId: item.productId,
        productName: item.productName,
        variantName: item.variantName ?? null,
        sku: item.sku ?? null,
        quantity: item.quantity,
        warrantyExpiresAt: item.warrantyExpiresAt ?? null,
        deliveries: deliveryByOrderItemId.get(item.id) ?? [],
      })),
    };
  }

  private createOrderNumber(): string {
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `ORD${Date.now()}${suffix}`.slice(0, 32);
  }

  private serializeOrder(order: Order, items: OrderItem[]) {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod ?? null,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      totalAmount: order.totalAmount,
      refundedAmount: order.refundedAmount,
      currency: order.currency,
      partnerApiKeyId: order.partnerApiKeyId ?? null,
      partnerReference: order.partnerReference ?? null,
      placedAt: order.placedAt,
      paidAt: order.paidAt ?? null,
      deliveredAt: order.deliveredAt ?? null,
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        variantName: item.variantName ?? null,
        sku: item.sku ?? null,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        totalAmount: item.totalAmount,
        warrantyExpiresAt: item.warrantyExpiresAt ?? null,
      })),
    };
  }
}
