import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';
import { Product } from '../../catalog/entities/product.entity';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';

@Entity('inventory_items')
@Check('chk_inventory_items_price', 'price >= 0')
@Index('idx_inventory_items_product_status', ['productId', 'status'])
@Index('idx_inventory_items_status_price', ['status', 'price'])
@Index('idx_inventory_items_status', ['status'])
@Index('idx_inventory_items_order_item_id', ['orderItemId'])
export class InventoryItem extends AuditableEntity {
  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product!: Product;

  /** Giá bán từng tài khoản (decimal string). Chỉ bán khi > 0. */
  @Column({ type: 'numeric', precision: 19, scale: 4 })
  price!: string;

  @Column({ name: 'order_item_id', type: 'uuid', nullable: true })
  orderItemId?: string | null;

  @ManyToOne(() => OrderItem, { nullable: true })
  @JoinColumn({ name: 'order_item_id' })
  orderItem?: OrderItem | null;

  @Column({ name: 'encrypted_payload', type: 'text' })
  encryptedPayload!: string;

  @Column({ name: 'encryption_key_version', type: 'int', default: 1 })
  encryptionKeyVersion!: number;

  @Column({ name: 'preview_images', type: 'text', array: true })
  previewImages!: string[];

  @Column({ name: 'public_metadata', type: 'jsonb' })
  publicMetadata!: {
    followerCount: number;
    videoCount: number;
    niche: string;
    engagementRate?: number;
    verifiedBadge?: boolean;
    lastActiveDate?: string;
    averageViews?: number;
    averageLikes?: number;
    region?: string;
    language?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;

  /** Giá vốn từng nick (decimal string). Chỉ trả trong API admin. */
  @Column({
    name: 'cost_price',
    type: 'numeric',
    precision: 19,
    scale: 4,
    nullable: true,
  })
  costPrice?: string | null;

  @Column({
    type: 'enum',
    enum: InventoryItemStatus,
    default: InventoryItemStatus.AVAILABLE,
  })
  status!: InventoryItemStatus;

  @Column({ name: 'reserved_until', type: 'timestamptz', nullable: true })
  reservedUntil?: Date | null;

  @Column({ name: 'sold_at', type: 'timestamptz', nullable: true })
  soldAt?: Date | null;
}
