import { Column, CreateDateColumn, Entity, Index } from 'typeorm';
import { UuidEntity } from '../../../common/base/uuid.entity';
import { UserActivityAction } from '../enums/user-activity-action.enum';

@Entity('user_activity_logs')
@Index('idx_user_activity_logs_account_created', ['accountId', 'createdAt'])
@Index('idx_user_activity_logs_ip_action_created', [
  'ipAddress',
  'action',
  'createdAt',
])
export class UserActivityLog extends UuidEntity {
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId?: string | null;

  @Column({ type: 'varchar', length: 60 })
  action!: UserActivityAction;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 500, nullable: true })
  userAgent?: string | null;

  @Column({ name: 'ref_type', type: 'varchar', length: 60, nullable: true })
  refType?: string | null;

  @Column({ name: 'ref_id', type: 'varchar', length: 120, nullable: true })
  refId?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
