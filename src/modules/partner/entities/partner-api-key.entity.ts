import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';
import { Account } from '../../identity/entities/account.entity';
import { PartnerScope } from '../enums/partner-scope.enum';

@Entity('partner_api_keys')
@Index('idx_partner_api_keys_account_id', ['accountId'])
@Index('idx_partner_api_keys_active', ['accountId', 'isActive'])
export class PartnerApiKey extends AuditableEntity {
  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account!: Account;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'key_prefix', type: 'varchar', length: 32 })
  keyPrefix!: string;

  @Column({ name: 'key_hash', type: 'varchar', length: 64, unique: true })
  keyHash!: string;

  @Column({
    type: 'jsonb',
    default: () => "'[]'",
  })
  scopes!: PartnerScope[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt?: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt?: Date | null;

  @Column({ name: 'revoked_by_account_id', type: 'uuid', nullable: true })
  revokedByAccountId?: string | null;

  @Column({
    name: 'revoke_reason',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  revokeReason?: string | null;

  @Column({ name: 'rotated_from_key_id', type: 'uuid', nullable: true })
  rotatedFromKeyId?: string | null;
}
