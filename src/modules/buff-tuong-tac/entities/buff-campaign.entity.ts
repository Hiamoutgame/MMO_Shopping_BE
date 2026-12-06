import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { SoftDeletableEntity } from '../../../common/base/soft-deletable.entity';
import { Season } from '../../seasons/entities/season.entity';
import { Product } from '../../catalog/entities/product.entity';
import { CampaignStatus } from '../enums/campaign-status.enum';
import { BuffType } from '../enums/buff-type.enum';

@Entity('chung_suc_campaigns')
export class BuffCampaign extends SoftDeletableEntity {
  @Column({ name: 'season_id', type: 'uuid', nullable: true })
  seasonId?: string | null;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  slug!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl?: string | null;

  // Loại buff: VIEW, LIKE, FOLLOW, COMMENT, SHARE
  @Column({
    name: 'buff_type',
    type: 'enum',
    enum: BuffType,
    enumName: 'buff_type_enum',
    default: BuffType.VIEW,
  })
  buffType!: BuffType;

  // Số lượt buff tối đa cho MỖI request, không phải tổng của campaign
  @Column({ name: 'max_quantity_per_order', type: 'int' })
  maxQuantityPerOrder!: number;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime!: Date;

  @Column({ name: 'end_time', type: 'timestamptz' })
  endTime!: Date;

  @Column({
    type: 'enum',
    enum: CampaignStatus,
    default: CampaignStatus.DRAFT,
  })
  status!: CampaignStatus;

  @Column({ name: 'completion_conditions', type: 'jsonb', nullable: true })
  completionConditions?: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true })
  rewards?: Record<string, any> | null;

  @ManyToOne(() => Season, { nullable: true })
  @JoinColumn({ name: 'season_id' })
  season?: Season | null;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product!: Product;
}
