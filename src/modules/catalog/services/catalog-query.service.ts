import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { formatMoney } from '../../../common/utils/money';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { assertTikTokProductSlug } from '../../inventory/utils/tiktok-product';
import { ProductStatus } from '../enums/product-status.enum';
import { Product } from '../entities/product.entity';

@Injectable()
export class CatalogQueryService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
  ) {}

  /**
   * Trả product đang ACTIVE, không phụ thuộc tồn kho.
   * Dùng cho favorite/view (không cần stock).
   */
  async getActiveProduct(productId: string): Promise<Product> {
    const product = await this.productRepository.findOne({
      where: { id: productId, status: ProductStatus.ACTIVE },
    });
    if (!product) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Product is not available.',
        errorCode: 'PRODUCT_NOT_AVAILABLE',
      });
    }
    return product;
  }

  /**
   * Trả Kho (Product) TikTok đang ACTIVE, chưa xóa, không phải Kho buff-*.
   * Không phụ thuộc tồn kho: Inventory dùng để nhập tài khoản đầu tiên.
   */
  async getActiveTikTokProduct(productId: string): Promise<Product> {
    const product = await this.getActiveProduct(productId);
    assertTikTokProductSlug(product.slug);
    return product;
  }

  /**
   * Thống kê tài khoản "đang bán" theo từng Kho: status AVAILABLE, price > 0,
   * Kho ACTIVE, chưa xóa, slug không bắt đầu `buff-`. `minPrice` là decimal
   * string 4 chữ số lẻ (MIN tính ở DB, không so sánh bằng Number).
   */
  async getSellableStatsByProduct(
    productIds: string[],
    manager?: EntityManager,
  ): Promise<Map<string, { count: number; minPrice: string }>> {
    if (!productIds.length) {
      return new Map();
    }
    const repository = manager
      ? manager.getRepository(InventoryItem)
      : this.inventoryRepository;
    const rows = await repository
      .createQueryBuilder('item')
      .innerJoin('item.product', 'product')
      .select('item.productId', 'productId')
      .addSelect('COUNT(*)', 'sellable')
      .addSelect('MIN(item.price)', 'minPrice')
      .where('item.productId IN (:...productIds)', { productIds })
      .andWhere('item.status = :status', {
        status: InventoryItemStatus.AVAILABLE,
      })
      .andWhere('item.price > 0')
      .andWhere('cardinality(item.preview_images) >= 1')
      .andWhere('product.status = :productStatus', {
        productStatus: ProductStatus.ACTIVE,
      })
      .andWhere('product.deletedAt IS NULL')
      .andWhere('product.slug NOT LIKE :buffPrefix', { buffPrefix: 'buff-%' })
      .groupBy('item.productId')
      .getRawMany<{ productId: string; sellable: string; minPrice: string }>();
    return new Map(
      rows.map((row) => [
        row.productId,
        { count: Number(row.sellable), minPrice: formatMoney(row.minPrice) },
      ]),
    );
  }

  /** Số tài khoản đang bán theo Kho (điều kiện như getSellableStatsByProduct). */
  async countSellableByProduct(
    productIds: string[],
    manager?: EntityManager,
  ): Promise<Map<string, number>> {
    const stats = await this.getSellableStatsByProduct(productIds, manager);
    return new Map([...stats].map(([id, stat]) => [id, stat.count]));
  }

  /** Tổng tài khoản (mọi trạng thái) trong từng Kho. */
  async countInventoryByProduct(
    productIds: string[],
  ): Promise<Map<string, number>> {
    if (!productIds.length) {
      return new Map();
    }
    const rows = await this.inventoryRepository
      .createQueryBuilder('item')
      .select('item.productId', 'productId')
      .addSelect('COUNT(*)', 'total')
      .where('item.productId IN (:...productIds)', { productIds })
      .groupBy('item.productId')
      .getRawMany<{ productId: string; total: string }>();
    return new Map(rows.map((row) => [row.productId, Number(row.total)]));
  }
}
