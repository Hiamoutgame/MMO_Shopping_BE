import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';
import { Account } from '../../identity/entities/account.entity';
import { PartnerScope } from '../enums/partner-scope.enum';

@Entity('partner_accesses')
@Index('idx_partner_accesses_enabled', ['enabled'])
export class PartnerAccess extends AuditableEntity {
  @Column({ name: 'account_id', type: 'uuid', unique: true })
  accountId!: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account!: Account;

  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  @Column({
    name: 'allowed_scopes',
    type: 'jsonb',
    default: () => "'[]'",
  })
  allowedScopes!: PartnerScope[];

  @Column({
    name: 'ip_whitelist',
    type: 'jsonb',
    default: () => "'[]'",
  })
  ipWhitelist!: string[];

  @Column({ name: 'rate_limit_per_minute', type: 'int', default: 60 })
  rateLimitPerMinute!: number;

  @Column({ name: 'max_active_keys', type: 'int', default: 3 })
  maxActiveKeys!: number;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @Column({ name: 'granted_by_account_id', type: 'uuid', nullable: true })
  grantedByAccountId?: string | null;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'granted_by_account_id' })
  grantedByAccount?: Account | null;

  @Column({ name: 'granted_at', type: 'timestamptz', nullable: true })
  grantedAt?: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt?: Date | null;
}
