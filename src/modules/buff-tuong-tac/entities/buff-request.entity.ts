import { Column, Entity, JoinColumn, ManyToOne, Index } from 'typeorm';
import { UuidEntity } from '../../../common/base/uuid.entity';
import { BuffCampaign } from './buff-campaign.entity';
import { Account } from '../../identity/entities/account.entity';
import { Order } from '../../commerce/entities/order.entity';
import { RequestStatus } from '../enums/request-status.enum';

export type BuffSubmission =
  | { type: 'Default'; serviceId: number }
  | { type: 'Custom Comments'; serviceId: number; encryptedComments: string };

@Entity('buff_requests')
@Index(['campaignId', 'accountId'])
@Index(['campaignId', 'joinedAt'])
@Index('idx_buff_requests_status', ['status'])
@Index('idx_buff_requests_platform', ['platform'], {
  where: 'platform IS NOT NULL',
})
@Index(
  'uq_buff_requests_processing_target',
  ['campaignId', 'targetAccountHash'],
  {
    unique: true,
    where: `status IN ('PENDING', 'CHECKING', 'PROCESSING')`,
  },
)
@Index('uq_buff_requests_external_order_id', ['externalOrderId'], {
  unique: true,
  where: 'external_order_id IS NOT NULL',
})
export class BuffRequest extends UuidEntity {
  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null;

  @Column({ name: 'target_account_hash', type: 'varchar', length: 64 })
  targetAccountHash!: string;

  @Column({ name: 'encrypted_target', type: 'text' })
  encryptedTarget!: string;

  @Column({ name: 'external_submission', type: 'jsonb', nullable: true })
  externalSubmission?: BuffSubmission | null;

  @Column({ name: 'requested_quantity', type: 'int' })
  requestedQuantity!: number;

  @Column({ name: 'completed_quantity', type: 'int', default: 0 })
  completedQuantity!: number;

  @Column({ name: 'failed_quantity', type: 'int', default: 0 })
  failedQuantity!: number;

  @Column({
    name: 'external_order_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  externalOrderId?: string | null;

  @Column({ name: 'tools_results', type: 'jsonb', nullable: true })
  toolsResults?: Record<string, any> | null;

  @Column({ name: 'platform', type: 'varchar', length: 50, nullable: true })
  platform?: string | null;

  @Column({
    type: 'enum',
    enum: RequestStatus,
    enumName: 'buff_request_status_enum',
    default: RequestStatus.PENDING,
  })
  status!: RequestStatus;

  @Column({ name: 'unit_price', type: 'numeric', precision: 19, scale: 4 })
  unitPrice!: string;

  @Column({ type: 'char', length: 3, default: 'VND' })
  currency!: string;

  @Column({
    name: 'joined_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  joinedAt!: Date;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt?: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any> | null;

  @ManyToOne(() => BuffCampaign)
  @JoinColumn({ name: 'campaign_id' })
  campaign!: BuffCampaign;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account!: Account;

  @ManyToOne(() => Order, { nullable: true })
  @JoinColumn({ name: 'order_id' })
  order?: Order | null;
}
