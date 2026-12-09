import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { UuidEntity } from '../../../common/base/uuid.entity';
import { Order } from '../../commerce/entities/order.entity';
import { WalletTransactionStatus } from '../enums/wallet-transaction-status.enum';
import { WalletTransactionType } from '../enums/wallet-transaction-type.enum';
import { PaymentTransaction } from './payment-transaction.entity';
import { Wallet } from './wallet.entity';

@Entity('wallet_transactions')
@Check('chk_wallet_transactions_amount', 'amount > 0')
@Check('chk_wallet_transactions_balance_after', 'balance_after >= 0')
@Check(
  'chk_wallet_transactions_balance_math',
  `(type = 'CREDIT' AND balance_after = balance_before + amount) OR (type = 'DEBIT' AND balance_after = balance_before - amount)`,
)
@Index('idx_wallet_transactions_wallet_id', ['walletId'])
@Index('idx_wallet_transactions_ref', ['refType', 'refId'], {
  where: 'ref_type IS NOT NULL AND ref_id IS NOT NULL',
})
@Index('uq_wallet_transactions_deposit_bonus_ref', ['refType', 'refId'], {
  unique: true,
  where:
    "purpose = 'DEPOSIT_BONUS' AND ref_type IS NOT NULL AND ref_id IS NOT NULL",
})
@Index(
  'uq_wallet_transactions_payment_transaction_id',
  ['paymentTransactionId'],
  {
    unique: true,
    where: 'payment_transaction_id IS NOT NULL',
  },
)
export class WalletTransaction extends UuidEntity {
  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId!: string;

  @ManyToOne(() => Wallet, (wallet) => wallet.transactions)
  @JoinColumn({ name: 'wallet_id' })
  wallet!: Wallet;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null;

  @ManyToOne(() => Order, { nullable: true })
  @JoinColumn({ name: 'order_id' })
  order?: Order | null;

  @Column({
    name: 'payment_transaction_id',
    type: 'uuid',
    nullable: true,
  })
  paymentTransactionId?: string | null;

  @ManyToOne(() => PaymentTransaction, { nullable: true })
  @JoinColumn({ name: 'payment_transaction_id' })
  paymentTransaction?: PaymentTransaction | null;

  @Column({
    type: 'enum',
    enum: WalletTransactionType,
  })
  type!: WalletTransactionType;

  @Column({ type: 'numeric', precision: 19, scale: 4 })
  amount!: string;

  @Column({ name: 'balance_before', type: 'numeric', precision: 19, scale: 4 })
  balanceBefore!: string;

  @Column({ name: 'balance_after', type: 'numeric', precision: 19, scale: 4 })
  balanceAfter!: string;

  @Column({
    type: 'enum',
    enum: WalletTransactionStatus,
    default: WalletTransactionStatus.COMPLETED,
  })
  status!: WalletTransactionStatus;

  @Column({
    name: 'idempotency_key',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  idempotencyKey!: string;

  @Column({ type: 'varchar', length: 80, default: 'GENERAL' })
  purpose!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason?: string | null;

  @Column({ name: 'created_by_account_id', type: 'uuid', nullable: true })
  createdByAccountId?: string | null;

  @Column({ name: 'ref_type', type: 'varchar', length: 60, nullable: true })
  refType?: string | null;

  @Column({ name: 'ref_id', type: 'varchar', length: 120, nullable: true })
  refId?: string | null;

  /** Identity do Postgres cấp; chỉ đọc. */
  @Column({
    name: 'ledger_seq',
    type: 'bigint',
    insert: false,
    update: false,
  })
  ledgerSeq!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
