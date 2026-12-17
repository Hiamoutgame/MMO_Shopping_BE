import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { UuidEntity } from '../../../common/base/uuid.entity';
import { Account } from '../../identity/entities/account.entity';
import { PartnerApiKey } from './partner-api-key.entity';

@Entity('partner_request_logs')
@Index('idx_partner_request_logs_account_created', ['accountId', 'createdAt'])
@Index('idx_partner_request_logs_key_created', ['apiKeyId', 'createdAt'])
@Index('idx_partner_request_logs_created_at', ['createdAt'])
export class PartnerRequestLog extends UuidEntity {
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId?: string | null;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account?: Account | null;

  @Column({ name: 'api_key_id', type: 'uuid', nullable: true })
  apiKeyId?: string | null;

  @ManyToOne(() => PartnerApiKey, { nullable: true })
  @JoinColumn({ name: 'api_key_id' })
  apiKey?: PartnerApiKey | null;

  @Column({ name: 'key_prefix', type: 'varchar', length: 32, nullable: true })
  keyPrefix?: string | null;

  @Column({ type: 'varchar', length: 10 })
  method!: string;

  @Column({ type: 'varchar', length: 255 })
  path!: string;

  @Column({ name: 'status_code', type: 'int' })
  statusCode!: number;

  @Column({ name: 'error_code', type: 'varchar', length: 80, nullable: true })
  errorCode?: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress?: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 255, nullable: true })
  userAgent?: string | null;

  @Column({ name: 'duration_ms', type: 'int' })
  durationMs!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
