import { Check, Column, Entity, Index, OneToMany } from 'typeorm';
import { SoftDeletableEntity } from '../../../common/base/soft-deletable.entity';
import { ProductStatus } from '../enums/product-status.enum';
import { ProductCategory } from './product-category.entity';

@Entity('products')
@Check(
  'chk_products_warranty_duration_days',
  'warranty_duration_days IS NULL OR warranty_duration_days >= 0',
)
@Index('idx_products_status', ['status'])
export class Product extends SoftDeletableEntity {
  @OneToMany(() => ProductCategory, (pc) => pc.product)
  productCategories!: ProductCategory[];

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  slug!: string;

  @Column({ type: 'enum', enum: ProductStatus, default: ProductStatus.DRAFT })
  status!: ProductStatus;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  images?: string[] | null;

  @Column({
    name: 'base_price',
    type: 'numeric',
    precision: 19,
    scale: 4,
    nullable: true,
  })
  basePrice?: string | null;

  @Column({
    name: 'minimum_selling_price',
    type: 'numeric',
    precision: 19,
    scale: 4,
    nullable: true,
  })
  minimumSellingPrice?: string | null;

  /** Số ngày bảo hành cho mọi tài khoản trong Kho. null = không bảo hành. */
  @Column({ name: 'warranty_duration_days', type: 'int', nullable: true })
  warrantyDurationDays?: number | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
