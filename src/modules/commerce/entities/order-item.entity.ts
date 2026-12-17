import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Order } from './order.entity';

@Entity('order_items')
@Check('chk_order_items_unit_price', 'unit_price >= 0')
@Check('chk_order_items_quantity', 'quantity > 0')
@Check('chk_order_items_total_amount', 'total_amount = unit_price * quantity')
@Index('idx_order_items_order_id', ['orderId'])
@Index('idx_order_items_product_id', ['productId'])
export class OrderItem extends AuditableEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId!: string;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order!: Order;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product!: Product;

  @Column({ name: 'product_name', type: 'varchar', length: 255 })
  productName!: string;

  /** Chỉ có ở đơn cũ (trước spec 008); đơn mới để null. */
  @Column({
    name: 'variant_name',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  variantName?: string | null;

  /** Chỉ có ở đơn cũ (trước spec 008); đơn mới để null. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  sku?: string | null;

  @Column({ name: 'unit_price', type: 'numeric', precision: 19, scale: 4 })
  unitPrice!: string;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({ name: 'total_amount', type: 'numeric', precision: 19, scale: 4 })
  totalAmount!: string;

  @Column({ name: 'warranty_expires_at', type: 'timestamptz', nullable: true })
  warrantyExpiresAt?: Date | null;
}
