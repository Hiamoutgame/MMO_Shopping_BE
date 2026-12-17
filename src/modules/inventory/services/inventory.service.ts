import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import {
  ImageStorageService,
  type UploadedImageFile,
} from '../../../common/services/image-storage.service';
import { formatMoney, money } from '../../../common/utils/money';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { CatalogQueryService } from '../../catalog/services/catalog-query.service';
import { AuditService } from '../../system/services/audit.service';
import {
  CreateInventoryItemDto,
  MAX_PREVIEW_IMAGES,
} from '../dto/create-inventory-item.dto';
import { QueryInventoryItemsDto } from '../dto/query-inventory-items.dto';
import { UpdateInventoryItemDto } from '../dto/update-inventory-item.dto';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { toInventoryAdminResponse } from '../utils/inventory-response';
import { assertTikTokProductSlug } from '../utils/tiktok-product';

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
    private readonly cryptoService: CryptoService,
    private readonly catalogQueryService: CatalogQueryService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly imageStorageService?: ImageStorageService,
  ) {}

  async findAll(query: QueryInventoryItemsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.inventoryRepository
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.product', 'product')
      // BIZ-UI-03: kho chỉ quản lý Sản phẩm TikTok, ẩn sản phẩm nội bộ buff-*.
      .where('(product.slug IS NULL OR product.slug NOT LIKE :buffPrefix)', {
        buffPrefix: 'buff-%',
      })
      .orderBy('item.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.status) {
      qb.andWhere('item.status = :status', { status: query.status });
    }
    if (query.productId) {
      qb.andWhere('item.productId = :productId', {
        productId: query.productId,
      });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((item) => this.toAdminResponse(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOne(id: string) {
    const item = await this.inventoryRepository.findOne({
      where: { id },
      relations: { product: true },
    });
    if (!item) {
      throw this.notFound();
    }
    return this.toAdminResponse(item);
  }

  async create(
    dto: CreateInventoryItemDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const product = await this.catalogQueryService.getActiveTikTokProduct(
      dto.productId,
    );
    assertTikTokProductSlug(product.slug);
    const item = await this.inventoryRepository.save(
      this.inventoryRepository.create({
        productId: dto.productId,
        price: formatMoney(dto.price),
        encryptedPayload: this.cryptoService.encryptJson(dto.payload),
        encryptionKeyVersion: 1,
        previewImages: dto.previewImages ?? [],
        publicMetadata: dto.publicMetadata,
        metadata: dto.metadata || null,
        costPrice:
          dto.costPrice === undefined || dto.costPrice === null
            ? null
            : formatMoney(dto.costPrice),
        status: InventoryItemStatus.AVAILABLE,
      }),
    );
    await this.auditService.log({
      adminAccountId,
      action: 'INVENTORY_CREATE',
      targetType: 'InventoryItem',
      targetId: item.id,
      metadata: { productId: dto.productId, price: formatMoney(dto.price) },
      ipAddress,
    });
    item.product = product;
    return { inventoryItem: this.toAdminResponse(item) };
  }

  async update(
    id: string,
    dto: UpdateInventoryItemDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const item = await this.inventoryRepository.findOne({
      where: { id },
      relations: { product: true },
    });
    if (!item) {
      throw this.notFound();
    }

    const productChanged =
      dto.productId !== undefined && dto.productId !== item.productId;
    const priceChanged =
      dto.price !== undefined && !money(dto.price).eq(money(item.price));
    const imagesChanged = dto.previewImages !== undefined;
    if (
      (productChanged || priceChanged || imagesChanged) &&
      item.status !== InventoryItemStatus.AVAILABLE &&
      item.status !== InventoryItemStatus.VOID
    ) {
      throw new ConflictException({
        success: false,
        data: null,
        message:
          'Không thể đổi Kho, giá hoặc ảnh của tài khoản đang giữ hoặc đã bán.',
        errorCode: 'CONFLICT',
      });
    }
    if (productChanged) {
      const product = await this.catalogQueryService.getActiveTikTokProduct(
        dto.productId as string,
      );
      assertTikTokProductSlug(product.slug);
      item.productId = product.id;
      item.product = product;
    }
    if (priceChanged) {
      item.price = formatMoney(dto.price as string);
    }
    if (dto.previewImages !== undefined) {
      item.previewImages = dto.previewImages;
    }
    if (dto.costPrice !== undefined) {
      item.costPrice =
        dto.costPrice === null ? null : formatMoney(dto.costPrice);
    }
    if (dto.payload) {
      item.encryptedPayload = this.cryptoService.encryptJson(dto.payload);
      item.encryptionKeyVersion = 1;
    }
    if (dto.publicMetadata) {
      // Field class của DTO luôn tồn tại với giá trị undefined, không được đè giá trị cũ.
      const changes = Object.entries(dto.publicMetadata).filter(
        ([, value]) => value !== undefined,
      );
      item.publicMetadata = {
        ...item.publicMetadata,
        ...Object.fromEntries(changes),
      };
    }
    if (dto.metadata !== undefined) {
      item.metadata = dto.metadata;
    }
    if (dto.status && dto.status !== item.status) {
      this.assertTransition(item.status, dto.status);
      item.status = dto.status;
      item.soldAt =
        dto.status === InventoryItemStatus.SOLD ? new Date() : item.soldAt;
    }

    const saved = await this.inventoryRepository.save(item);
    await this.auditService.log({
      adminAccountId,
      action: 'INVENTORY_UPDATE',
      targetType: 'InventoryItem',
      targetId: saved.id,
      metadata: {
        status: saved.status,
        productId: saved.productId,
        price: saved.price,
      },
      ipAddress,
    });
    return { inventoryItem: this.toAdminResponse(saved) };
  }

  async addPreviewImages(
    id: string,
    files: UploadedImageFile[],
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const item = await this.inventoryRepository.findOne({ where: { id } });
    if (!item) {
      throw this.notFound();
    }
    if (
      item.status !== InventoryItemStatus.AVAILABLE &&
      item.status !== InventoryItemStatus.VOID
    ) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Không thể thêm ảnh cho tài khoản đang giữ hoặc đã bán.',
        errorCode: 'CONFLICT',
      });
    }
    if (!this.imageStorageService) {
      throw new Error('ImageStorageService is not configured');
    }

    const existing = item.previewImages ?? [];
    if (existing.length + files.length > MAX_PREVIEW_IMAGES) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: `Mỗi tài khoản chỉ lưu tối đa ${MAX_PREVIEW_IMAGES} ảnh.`,
        errorCode: 'VALIDATION_ERROR',
      });
    }

    const uploadedUrls = await this.imageStorageService.uploadImages(
      files,
      `inventory-items/${item.id}`,
    );
    item.previewImages = [...new Set([...existing, ...uploadedUrls])];
    const saved = await this.inventoryRepository.save(item);

    await this.auditService.log({
      adminAccountId,
      action: 'INVENTORY_IMAGES_UPLOAD',
      targetType: 'InventoryItem',
      targetId: saved.id,
      metadata: {
        addedCount: uploadedUrls.length,
        totalCount: saved.previewImages.length,
      },
      ipAddress,
    });

    return {
      inventoryItemId: saved.id,
      previewImages: saved.previewImages,
    };
  }

  /**
   * Khóa (FOR UPDATE, theo thứ tự id) các tài khoản khách đã chọn và kiểm tra
   * điều kiện "đang bán": AVAILABLE, price > 0, Kho ACTIVE chưa xóa, không phải
   * Kho buff-*. Thiếu bất kỳ tài khoản nào -> INVENTORY_NOT_AVAILABLE (không
   * có nhánh chọn tài khoản khác). Trả về tài khoản kèm Kho, theo thứ tự id.
   */
  async lockSellableItems(
    manager: EntityManager,
    inventoryItemIds: string[],
  ): Promise<InventoryItem[]> {
    const ids = [...new Set(inventoryItemIds)].sort();
    if (ids.length === 0) {
      throw this.inventoryNotAvailable();
    }

    const locked: Array<{ id: string }> = await manager.query(
      `SELECT i."id"
         FROM "inventory_items" i
         JOIN "products" p ON p."id" = i."product_id"
        WHERE i."id" = ANY($1::uuid[])
          AND i."status" = $2
          AND i."price" > 0
          AND cardinality(i."preview_images") >= 1
          AND p."status" = $3
          AND p."deleted_at" IS NULL
          AND p."slug" NOT LIKE 'buff-%'
        ORDER BY i."id"
        FOR UPDATE OF i`,
      [ids, InventoryItemStatus.AVAILABLE, ProductStatus.ACTIVE],
    );
    if (locked.length !== ids.length) {
      throw this.inventoryNotAvailable();
    }

    const items = await manager.find(InventoryItem, {
      where: { id: In(ids) },
      relations: { product: true },
      order: { id: 'ASC' },
    });
    if (items.length !== ids.length) {
      throw this.inventoryNotAvailable();
    }
    return items;
  }

  /**
   * Gán tài khoản đã khóa (lockSellableItems) cho dòng đơn. Ví/Partner -> SOLD
   * (+ soldAt); QR -> RESERVED (+ reservedUntil, mặc định 10 phút).
   */
  async assignToOrderItem(
    manager: EntityManager,
    item: InventoryItem,
    orderItemId: string,
    status: InventoryItemStatus.RESERVED | InventoryItemStatus.SOLD,
    reservedUntil?: Date,
  ): Promise<InventoryItem> {
    item.orderItemId = orderItemId;
    item.status = status;
    if (status === InventoryItemStatus.SOLD) {
      item.soldAt = new Date();
      item.reservedUntil = null;
    } else {
      item.reservedUntil =
        reservedUntil || new Date(Date.now() + 10 * 60 * 1000);
    }
    return manager.save(InventoryItem, item);
  }

  private inventoryNotAvailable() {
    return new BadRequestException({
      success: false,
      data: null,
      message: 'Inventory is not available.',
      errorCode: 'INVENTORY_NOT_AVAILABLE',
    });
  }

  async sellReserved(
    manager: EntityManager,
    inventoryItemId: string,
    orderItemId: string,
  ): Promise<InventoryItem> {
    const item = await manager.findOne(InventoryItem, {
      where: { id: inventoryItemId },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      !item ||
      item.status !== InventoryItemStatus.RESERVED ||
      item.orderItemId !== orderItemId
    ) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Reserved inventory is not sellable.',
        errorCode: 'INVENTORY_NOT_SELLABLE',
      });
    }

    item.status = InventoryItemStatus.SOLD;
    item.soldAt = new Date();
    item.reservedUntil = null;
    return manager.save(InventoryItem, item);
  }

  /**
   * Trả mọi đơn vị RESERVED gắn với các dòng đơn về AVAILABLE. Khóa theo id
   * tăng dần (cùng thứ tự với luồng thanh toán). Lỗi được ném ra để caller
   * rollback; trả về số đơn vị đã giải phóng.
   */
  async releaseReservedForOrderItems(
    manager: EntityManager,
    orderItemIds: string[],
  ): Promise<number> {
    if (orderItemIds.length === 0) {
      return 0;
    }
    const units = await manager.find(InventoryItem, {
      where: { orderItemId: In(orderItemIds) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    const reserved = units.filter(
      (unit) => unit.status === InventoryItemStatus.RESERVED,
    );
    if (reserved.length > 0) {
      await manager.update(
        InventoryItem,
        { id: In(reserved.map((unit) => unit.id)) },
        {
          status: InventoryItemStatus.AVAILABLE,
          orderItemId: null,
          reservedUntil: null,
        },
      );
    }
    return reserved.length;
  }

  decryptDeliveryPayload(item: InventoryItem): unknown;
  decryptDeliveryPayload(itemId: string): Promise<unknown>;
  decryptDeliveryPayload(itemOrId: InventoryItem | string): unknown {
    if (typeof itemOrId === 'string') {
      return this.inventoryRepository
        .findOne({ where: { id: itemOrId } })
        .then((item) => {
          if (!item) {
            throw new NotFoundException(`Inventory item ${itemOrId} not found`);
          }
          return this.cryptoService.decryptJson(item.encryptedPayload);
        });
    }
    return this.cryptoService.decryptJson(itemOrId.encryptedPayload);
  }

  private assertTransition(from: InventoryItemStatus, to: InventoryItemStatus) {
    const allowed: Record<InventoryItemStatus, InventoryItemStatus[]> = {
      [InventoryItemStatus.AVAILABLE]: [
        InventoryItemStatus.RESERVED,
        InventoryItemStatus.VOID,
      ],
      [InventoryItemStatus.RESERVED]: [
        InventoryItemStatus.SOLD,
        InventoryItemStatus.VOID,
      ],
      [InventoryItemStatus.SOLD]: [],
      [InventoryItemStatus.VOID]: [],
    };
    if (!allowed[from].includes(to)) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: `Invalid inventory transition ${from} -> ${to}.`,
        errorCode: 'INVALID_INVENTORY_TRANSITION',
      });
    }
  }

  private notFound() {
    return new NotFoundException({
      success: false,
      data: null,
      message: 'Inventory item not found.',
      errorCode: 'NOT_FOUND',
    });
  }

  private toAdminResponse(item: InventoryItem) {
    return toInventoryAdminResponse(item);
  }
}
