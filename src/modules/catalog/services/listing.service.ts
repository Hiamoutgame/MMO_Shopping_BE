import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { formatMoney, money } from '../../../common/utils/money';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { ListingSort, QueryListingDto } from '../dto/query-listing.dto';
import { ProductStatus } from '../enums/product-status.enum';

/** Cột cần đọc: tuyệt đối không select payload mã hóa, giá vốn, metadata nội bộ. */
const LISTING_COLUMNS = [
  'item.id',
  'item.productId',
  'item.price',
  'item.previewImages',
  'item.publicMetadata',
  'item.createdAt',
  'product.id',
  'product.name',
  'product.slug',
  'product.description',
  'product.images',
  'product.warrantyDurationDays',
];

@Injectable()
export class ListingService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
  ) {}

  async listListings(query: QueryListingDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      money(query.minPrice).gt(money(query.maxPrice))
    ) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'minPrice must not be greater than maxPrice',
        errorCode: 'VALIDATION_ERROR',
      });
    }

    const qb = this.sellableQuery();
    if (query.productId) {
      qb.andWhere('item.productId = :productId', {
        productId: query.productId,
      });
    }
    if (query.categoryId) {
      qb.andWhere(
        'product.id IN (SELECT pc.product_id FROM product_categories pc WHERE pc.category_id = :categoryId)',
        { categoryId: query.categoryId },
      );
    }
    if (query.search) {
      const escaped = query.search.replace(/[\\%_]/g, (c) => `\\${c}`);
      qb.andWhere(
        `(LOWER(product.name) LIKE LOWER(:search) OR LOWER(item.public_metadata ->> 'niche') LIKE LOWER(:search))`,
        { search: `%${escaped}%` },
      );
    }
    if (query.minPrice !== undefined) {
      qb.andWhere('item.price >= :minPrice', {
        minPrice: formatMoney(query.minPrice),
      });
    }
    if (query.maxPrice !== undefined) {
      qb.andWhere('item.price <= :maxPrice', {
        maxPrice: formatMoney(query.maxPrice),
      });
    }

    switch (query.sort) {
      case ListingSort.PRICE_ASC:
        qb.orderBy('item.price', 'ASC').addOrderBy('item.id', 'ASC');
        break;
      case ListingSort.PRICE_DESC:
        qb.orderBy('item.price', 'DESC').addOrderBy('item.id', 'ASC');
        break;
      default:
        qb.orderBy('item.createdAt', 'DESC').addOrderBy('item.id', 'ASC');
    }

    const [items, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return {
      items: items.map((item) => this.serializeListing(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getListing(inventoryItemId: string) {
    const item = await this.sellableQuery()
      .andWhere('item.id = :inventoryItemId', { inventoryItemId })
      .getOne();
    if (!item) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Listing not found.',
        errorCode: 'NOT_FOUND',
      });
    }
    return {
      listing: {
        ...this.serializeListing(item),
        productDescription: item.product.description ?? null,
        productImageUrls: item.product.images ?? [],
      },
    };
  }

  /** Điều kiện "đang bán" (BIZ-UI-02), cùng điều kiện CatalogQueryService.getSellableStatsByProduct. */
  private sellableQuery(): SelectQueryBuilder<InventoryItem> {
    return this.inventoryRepository
      .createQueryBuilder('item')
      .innerJoin('item.product', 'product')
      .select(LISTING_COLUMNS)
      .where('item.status = :status', { status: InventoryItemStatus.AVAILABLE })
      .andWhere('item.price > 0')
      .andWhere('cardinality(item.preview_images) >= 1')
      .andWhere('product.status = :productStatus', {
        productStatus: ProductStatus.ACTIVE,
      })
      .andWhere('product.deletedAt IS NULL')
      .andWhere('product.slug NOT LIKE :buffPrefix', { buffPrefix: 'buff-%' });
  }

  /** Chỉ các trường công khai trong hợp đồng GET /listings. */
  private serializeListing(item: InventoryItem) {
    return {
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      productSlug: item.product.slug,
      price: formatMoney(item.price),
      warrantyDurationDays: item.product.warrantyDurationDays ?? null,
      previewImages: item.previewImages,
      publicMetadata: item.publicMetadata,
      createdAt: item.createdAt,
    };
  }
}
