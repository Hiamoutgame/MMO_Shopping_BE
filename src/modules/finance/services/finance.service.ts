import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { ADMIN_PANEL_ERROR_CODES } from '../../../common/errors/admin-panel-error-codes';
import { formatMoney, money } from '../../../common/utils/money';
import { Account } from '../../identity/entities/account.entity';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { AdjustBalanceDto } from '../dto/adjust-balance.dto';
import {
  PaymentCallbackDto,
  PaymentCallbackStatus,
} from '../dto/payment-callback.dto';
import {
  QueryPaymentTransactionsDto,
  QueryWalletLedgersDto,
} from '../dto/query-finance.dto';
import { PaymentTransaction } from '../entities/payment-transaction.entity';
import { WalletTransaction } from '../entities/wallet-transaction.entity';
import { Wallet } from '../entities/wallet.entity';
import { PaymentProvider } from '../enums/payment-provider.enum';
import { PaymentTransactionStatus } from '../enums/payment-transaction-status.enum';
import { WalletTransactionStatus } from '../enums/wallet-transaction-status.enum';
import { WalletTransactionType } from '../enums/wallet-transaction-type.enum';

@Injectable()
export class FinanceService {
  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepository: Repository<Wallet>,
    @InjectRepository(PaymentTransaction)
    private readonly paymentRepository: Repository<PaymentTransaction>,
    @InjectRepository(WalletTransaction)
    private readonly walletTransactionRepository: Repository<WalletTransaction>,
    private readonly dataSource: DataSource,
    private readonly idempotencyService: IdempotencyService,
    private readonly cryptoService: CryptoService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async getWallet(accountId: string) {
    const wallet = await this.ensureWallet(accountId);
    return { wallet: this.serializeWallet(wallet) };
  }

  async creditOwnAdminWallet(
    adminAccountId: string,
    amount: string,
    idempotencyKey?: string,
  ) {
    const key = idempotencyKey?.trim();
    if (!key || key.length > 100) {
      throw new BadRequestException(
        'Idempotency-Key must contain between 1 and 100 characters.',
      );
    }

    const ledgerKey = `admin-self-credit:${this.idempotencyService.hash([adminAccountId, key])}`;
    const formattedAmount = formatMoney(amount);
    return this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(Wallet)
        .values({ accountId: adminAccountId, currency: 'VND', balance: '0' })
        .orIgnore()
        .execute();

      const transaction = await this.credit(manager, {
        accountId: adminAccountId,
        amount: formattedAmount,
        currency: 'VND',
        purpose: 'ADMIN_SELF_CREDIT',
        idempotencyKey: ledgerKey,
        description: 'Admin self-credit',
      });
      if (transaction.amount !== formattedAmount) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Idempotency key was reused with a different amount.',
          errorCode: 'IDEMPOTENCY_CONFLICT',
        });
      }
      return { walletTransaction: this.serializeLedger(transaction) };
    });
  }

  getOrCreateWallet(accountId: string, manager: EntityManager) {
    return this.ensureWallet(accountId, manager);
  }

  async handlePaymentCallback(
    provider: PaymentProvider,
    dto: PaymentCallbackDto,
    rawBody: Buffer | string,
    timestamp?: string,
    signature?: string,
  ) {
    if (provider === PaymentProvider.SEPAY) {
      // SePay có webhook riêng (Apikey + nhật ký sự kiện); không nhận qua HMAC chung.
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Use /v1/payments/sepay/webhook for SePay.',
        errorCode: 'UNSUPPORTED_PROVIDER',
      });
    }
    if (!this.cryptoService.verifyHmac(rawBody, timestamp, signature)) {
      throw new UnauthorizedException({
        success: false,
        data: null,
        message: 'Invalid payment callback signature.',
        errorCode: 'INVALID_SIGNATURE',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash(dto);
      const idempotency = await this.idempotencyService.begin(
        manager,
        `payment-callback:${provider}`,
        dto.providerTransactionId,
        requestHash,
        null,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      const payment = await manager.findOne(PaymentTransaction, {
        where: { provider, merchantReference: dto.merchantReference },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) {
        throw this.notFound('Payment transaction not found.');
      }
      if (
        payment.amount !== formatMoney(dto.amount) ||
        payment.currency !== dto.currency.toUpperCase()
      ) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Payment callback amount or currency does not match.',
          errorCode: 'PAYMENT_MISMATCH',
        });
      }

      const existingProviderTx = await manager.findOne(PaymentTransaction, {
        where: { provider, providerTransactionId: dto.providerTransactionId },
      });
      if (existingProviderTx && existingProviderTx.id !== payment.id) {
        throw new ConflictException('Provider transaction already exists.');
      }

      payment.providerTransactionId = dto.providerTransactionId;
      payment.status =
        dto.status === PaymentCallbackStatus.SUCCEEDED
          ? PaymentTransactionStatus.SUCCEEDED
          : PaymentTransactionStatus.FAILED;
      payment.completedAt = new Date();
      payment.metadata = {
        ...(payment.metadata || {}),
        callback: dto.metadata || null,
      };
      await manager.save(PaymentTransaction, payment);

      if (payment.status === PaymentTransactionStatus.SUCCEEDED) {
        await this.credit(manager, {
          accountId: payment.accountId,
          amount: payment.amount,
          currency: payment.currency,
          purpose: 'DEPOSIT',
          idempotencyKey: `deposit:${payment.id}`,
          paymentTransactionId: payment.id,
          description: 'Wallet deposit',
        });
      }

      const response = { paymentTransaction: this.serializePayment(payment) };
      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );
      return response;
    });
  }

  async listWalletTransactions(
    accountId: string,
    query: QueryWalletLedgersDto,
  ) {
    const wallet = await this.ensureWallet(accountId);
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const [items, total] = await this.walletTransactionRepository.findAndCount({
      where: { walletId: wallet.id },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return this.paginated(
      items.map((item) => this.serializeLedger(item)),
      total,
      page,
      pageSize,
    );
  }

  async listPaymentTransactions(query: QueryPaymentTransactionsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.paymentRepository
      .createQueryBuilder('payment')
      .orderBy('payment.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (query.accountId) {
      qb.andWhere('payment.accountId = :accountId', {
        accountId: query.accountId,
      });
    }
    if (query.status) {
      qb.andWhere('payment.status = :status', { status: query.status });
    }
    const [items, total] = await qb.getManyAndCount();
    return this.paginated(
      items.map((item) => this.serializePayment(item)),
      total,
      page,
      pageSize,
    );
  }

  async getPaymentTransaction(id: string) {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw this.notFound('Payment transaction not found.');
    }
    return { paymentTransaction: this.serializePayment(payment) };
  }

  async listWalletLedgers(query: QueryWalletLedgersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.walletTransactionRepository
      .createQueryBuilder('ledger')
      .leftJoinAndSelect('ledger.wallet', 'wallet')
      .orderBy('ledger.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (query.accountId) {
      qb.andWhere('wallet.accountId = :accountId', {
        accountId: query.accountId,
      });
    }
    if (query.purpose) {
      qb.andWhere('ledger.purpose = :purpose', {
        purpose: query.purpose,
      });
    }
    const [items, total] = await qb.getManyAndCount();
    return this.paginated(
      items.map((item) => this.serializeLedger(item)),
      total,
      page,
      pageSize,
    );
  }

  async debit(
    manager: EntityManager,
    input: {
      accountId: string;
      amount: string;
      currency: string;
      purpose: string;
      idempotencyKey: string;
      orderId?: string | null;
      description?: string | null;
      reason?: string | null;
      createdByAccountId?: string | null;
      refType?: string | null;
      refId?: string | null;
    },
  ): Promise<WalletTransaction> {
    return this.moveBalance(manager, WalletTransactionType.DEBIT, input);
  }

  async credit(
    manager: EntityManager,
    input: {
      accountId: string;
      amount: string;
      currency: string;
      purpose: string;
      idempotencyKey: string;
      orderId?: string | null;
      paymentTransactionId?: string | null;
      description?: string | null;
      reason?: string | null;
      createdByAccountId?: string | null;
      refType?: string | null;
      refId?: string | null;
    },
  ): Promise<WalletTransaction> {
    return this.moveBalance(manager, WalletTransactionType.CREDIT, input);
  }

  async refund(
    manager: EntityManager,
    input: {
      accountId: string;
      amount: string;
      currency: string;
      orderId: string;
      idempotencyKey: string;
      description?: string | null;
    },
  ): Promise<WalletTransaction> {
    return this.credit(manager, { ...input, purpose: 'REFUND' });
  }

  async adjustBalance(
    adminAccountId: string,
    targetAccountId: string,
    dto: AdjustBalanceDto,
    idempotencyKey?: string,
    ipAddress?: string | null,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Idempotency-Key header is required.',
        errorCode: 'IDEMPOTENCY_KEY_REQUIRED',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash({
        targetAccountId,
        direction: dto.direction,
        amount: dto.amount,
        reason: dto.reason,
      });
      const idempotency = await this.idempotencyService.begin(
        manager,
        `admin-balance-adjustment:${adminAccountId}`,
        idempotencyKey,
        requestHash,
        adminAccountId,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      const targetAccount = await manager.findOne(Account, {
        where: { id: targetAccountId },
      });
      if (!targetAccount) {
        throw this.notFound('Account not found.');
      }

      const ledgerIdempotencyKey = `admin-adj:${adminAccountId}:${idempotencyKey}`;
      let tx: WalletTransaction;

      if (dto.direction === 'CREDIT') {
        tx = await this.credit(manager, {
          accountId: targetAccountId,
          amount: dto.amount,
          currency: 'VND',
          purpose: 'ADMIN_ADJUSTMENT',
          idempotencyKey: ledgerIdempotencyKey,
          description: dto.reason,
          reason: dto.reason,
          createdByAccountId: adminAccountId,
          refType: 'ADMIN_ADJUSTMENT',
          refId: idempotency.record.id,
        });
      } else {
        try {
          tx = await this.debit(manager, {
            accountId: targetAccountId,
            amount: dto.amount,
            currency: 'VND',
            purpose: 'ADMIN_ADJUSTMENT',
            idempotencyKey: ledgerIdempotencyKey,
            description: dto.reason,
            reason: dto.reason,
            createdByAccountId: adminAccountId,
            refType: 'ADMIN_ADJUSTMENT',
            refId: idempotency.record.id,
          });
        } catch (error) {
          if (error instanceof BadRequestException) {
            throw new UnprocessableEntityException({
              success: false,
              data: null,
              message: 'Wallet balance is insufficient.',
              errorCode: ADMIN_PANEL_ERROR_CODES.INSUFFICIENT_FUNDS,
            });
          }
          throw error;
        }
      }

      if (this.auditService) {
        await this.auditService.log({
          adminAccountId,
          action: 'ADMIN_BALANCE_ADJUSTED',
          targetType: 'WALLET',
          targetId: tx.walletId,
          metadata: {
            targetAccountId,
            direction: dto.direction,
            amount: tx.amount,
            reason: dto.reason,
            walletTransactionId: tx.id,
          },
          ipAddress,
          manager,
        });
      }

      const response = { walletTransaction: this.serializeLedger(tx) };
      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );
      return response;
    });
  }

  /**
   * Đối soát toàn bộ ví: số dư phải bằng tổng ledger, chuỗi balance_before
   * phải nối đúng balance_after dòng trước, mỗi nạp tiền thành công phải có
   * đúng một dòng ledger cùng số tiền (trừ sự kiện PROCESSED của đơn SEPAY_DIRECT
   * đã thanh toán, vì loại đơn này không đi qua ví). Chỉ đọc, không tự sửa dữ liệu.
   */
  async reconcile() {
    const walletMismatches = await this.dataSource.query<
      Record<string, unknown>[]
    >(`
      WITH ordered AS (
        SELECT wallet_id, type, amount, balance_before, balance_after,
          LAG(balance_after) OVER (PARTITION BY wallet_id ORDER BY ledger_seq) AS prev_after
        FROM wallet_transactions
      ), ledger AS (
        SELECT wallet_id,
          SUM(CASE WHEN type = 'CREDIT' THEN amount ELSE -amount END) AS net,
          COUNT(*) AS entries,
          COUNT(*) FILTER (WHERE prev_after IS NOT NULL AND prev_after <> balance_before) AS broken_links
        FROM ordered GROUP BY wallet_id
      )
      SELECT w.id AS "walletId", w.account_id AS "accountId", a.email,
        w.balance::text AS balance,
        COALESCE(l.net, 0)::text AS "ledgerNet",
        COALESCE(l.entries, 0)::int AS entries,
        COALESCE(l.broken_links, 0)::int AS "brokenLinks"
      FROM wallets w
      LEFT JOIN ledger l ON l.wallet_id = w.id
      LEFT JOIN accounts a ON a.id = w.account_id
      WHERE w.balance <> COALESCE(l.net, 0) OR COALESCE(l.broken_links, 0) > 0
      ORDER BY w.updated_at DESC
      LIMIT 200
    `);

    const paymentIssues = await this.dataSource.query<
      Record<string, unknown>[]
    >(`
      SELECT p.id AS "paymentTransactionId", p.account_id AS "accountId",
        p.merchant_reference AS "merchantReference", p.amount::text AS amount,
        COUNT(wt.id)::int AS "ledgerEntries",
        COALESCE(SUM(wt.amount), 0)::text AS "ledgerAmount"
      FROM payment_transactions p
      LEFT JOIN wallet_transactions wt
        ON wt.payment_transaction_id = p.id
        AND wt.purpose <> 'DEPOSIT_BONUS'
      WHERE p.type = 'DEPOSIT' AND p.status = 'SUCCEEDED'
      GROUP BY p.id
      HAVING COUNT(wt.id) <> 1 OR COALESCE(SUM(wt.amount), 0) <> p.amount
      LIMIT 200
    `);

    const orphanLedgers = await this.dataSource.query<
      Record<string, unknown>[]
    >(`
      SELECT wt.id AS "walletTransactionId", wt.payment_transaction_id AS "paymentTransactionId",
        p.status AS "paymentStatus", wt.amount::text AS amount
      FROM wallet_transactions wt
      JOIN payment_transactions p ON p.id = wt.payment_transaction_id
      WHERE p.status <> 'SUCCEEDED'
        AND wt.purpose NOT IN ('ADMIN_ADJUSTMENT', 'MANUAL_DEPOSIT', 'DEPOSIT_BONUS', 'AFFILIATE_PAYOUT')
      LIMIT 200
    `);

    const eventsWithoutLedger = await this.dataSource.query<
      Record<string, unknown>[]
    >(`
      SELECT e.id AS "eventId", e.provider_event_id AS "providerEventId",
        e.status, e.amount::text AS amount
      FROM payment_webhook_events e
      WHERE e.status IN ('PROCESSED', 'RESOLVED') AND e.wallet_transaction_id IS NULL
        AND (
          e.status <> 'PROCESSED'
          OR NOT EXISTS (
            SELECT 1 FROM orders o
            WHERE o.payment_code = e.payment_code
              AND o.payment_method = 'SEPAY_DIRECT'
              AND o.payment_status IN ('PAID', 'REFUNDED')
          )
        )
      LIMIT 200
    `);

    const [totals] = await this.dataSource.query<Record<string, unknown>[]>(`
      SELECT
        (SELECT COUNT(*) FROM wallets)::int AS "walletsChecked",
        (SELECT COALESCE(SUM(balance), 0) FROM wallets)::text AS "totalBalance",
        (SELECT COUNT(*) FROM payment_webhook_events WHERE status = 'NEEDS_REVIEW')::int AS "eventsNeedingReview"
    `);

    return {
      checkedAt: new Date(),
      ok:
        walletMismatches.length === 0 &&
        paymentIssues.length === 0 &&
        orphanLedgers.length === 0 &&
        eventsWithoutLedger.length === 0,
      ...totals,
      walletMismatches,
      paymentIssues,
      orphanLedgers,
      eventsWithoutLedger,
    };
  }

  private async moveBalance(
    manager: EntityManager,
    type: WalletTransactionType,
    input: {
      accountId: string;
      amount: string;
      currency: string;
      purpose: string;
      idempotencyKey: string;
      orderId?: string | null;
      paymentTransactionId?: string | null;
      description?: string | null;
      reason?: string | null;
      createdByAccountId?: string | null;
      refType?: string | null;
      refId?: string | null;
    },
  ) {
    const existing = await manager.findOne(WalletTransaction, {
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      return existing;
    }

    const wallet = await this.ensureWallet(input.accountId, manager, true);
    // Kiểm tra lại sau khi giữ khóa ví: request song song cùng key đã chờ khóa
    // sẽ thấy dòng ledger vừa ghi và trả lại nó thay vì ghi lần hai.
    const committed = await manager.findOne(WalletTransaction, {
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (committed) {
      return committed;
    }
    if (wallet.currency !== input.currency.toUpperCase()) {
      throw new BadRequestException('Wallet currency mismatch.');
    }
    const amount = money(input.amount);
    const before = money(wallet.balance);
    const after =
      type === WalletTransactionType.CREDIT
        ? before.plus(amount)
        : before.minus(amount);
    if (after.lt(0)) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Wallet balance is insufficient.',
        errorCode: 'INSUFFICIENT_BALANCE',
      });
    }

    wallet.balance = formatMoney(after);
    await manager.save(Wallet, wallet);
    return manager.save(
      WalletTransaction,
      manager.create(WalletTransaction, {
        walletId: wallet.id,
        orderId: input.orderId || null,
        paymentTransactionId: input.paymentTransactionId || null,
        type,
        amount: formatMoney(amount),
        balanceBefore: formatMoney(before),
        balanceAfter: formatMoney(after),
        status: WalletTransactionStatus.COMPLETED,
        idempotencyKey: input.idempotencyKey,
        purpose: input.purpose,
        description: input.description || null,
        reason: input.reason || null,
        createdByAccountId: input.createdByAccountId || null,
        refType: input.refType || null,
        refId: input.refId || null,
      }),
    );
  }

  private async ensureWallet(
    accountId: string,
    manager?: EntityManager,
    lock = false,
  ): Promise<Wallet> {
    const repository = manager
      ? manager.getRepository(Wallet)
      : this.walletRepository;
    let wallet = await repository.findOne({
      where: { accountId },
      lock: lock ? { mode: 'pessimistic_write' } : undefined,
    });
    if (!wallet) {
      wallet = await repository.save(
        repository.create({ accountId, currency: 'VND', balance: '0' }),
      );
    }
    return wallet;
  }

  private serializeWallet(wallet: Wallet) {
    return {
      id: wallet.id,
      accountId: wallet.accountId,
      currency: wallet.currency,
      balance: wallet.balance,
      updatedAt: wallet.updatedAt,
    };
  }

  private serializePayment(payment: PaymentTransaction) {
    return {
      id: payment.id,
      accountId: payment.accountId,
      provider: payment.provider,
      merchantReference: payment.merchantReference,
      providerTransactionId: payment.providerTransactionId,
      type: payment.type,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      metadata: payment.metadata,
      completedAt: payment.completedAt,
      createdAt: payment.createdAt,
    };
  }

  private serializeLedger(tx: WalletTransaction) {
    return {
      id: tx.id,
      walletId: tx.walletId,
      orderId: tx.orderId,
      paymentTransactionId: tx.paymentTransactionId,
      type: tx.type,
      amount: tx.amount,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
      status: tx.status,
      purpose: tx.purpose,
      description: tx.description,
      reason: tx.reason ?? null,
      createdByAccountId: tx.createdByAccountId ?? null,
      refType: tx.refType ?? null,
      refId: tx.refId ?? null,
      ledgerSeq: tx.ledgerSeq,
      createdAt: tx.createdAt,
    };
  }

  private paginated<T>(
    items: T[],
    total: number,
    page: number,
    pageSize: number,
  ) {
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private notFound(message: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message,
      errorCode: 'NOT_FOUND',
    });
  }
}
