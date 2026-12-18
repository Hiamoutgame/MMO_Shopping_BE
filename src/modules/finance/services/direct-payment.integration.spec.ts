/**
 * Integration test trên PostgreSQL thật cho luồng SePay Direct (đơn hàng) và
 * regression của checkout bằng ví: migration thật, service thật; queue là
 * fake chỉ ghi lại job.
 *
 * Chạy:  TEST_DATABASE_URL=postgresql://user:pass@host:5432/db npx jest direct-payment.integration --runInBand
 * Không có TEST_DATABASE_URL thì cả suite được bỏ qua (CI unit vẫn xanh).
 * CẢNH BÁO: suite xóa toàn bộ schema public của database được trỏ tới.
 */
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import type { SepayConfig } from '../../../config/sepay.config';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { Product } from '../../catalog/entities/product.entity';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { Order } from '../../commerce/entities/order.entity';
import { Voucher } from '../../commerce/entities/voucher.entity';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { PaymentMethod } from '../../commerce/enums/payment-method.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { CommerceService } from '../../commerce/services/commerce.service';
import { OrderDeliveryWorker } from '../../commerce/workers/order-delivery.worker';
import { PaymentTimeoutWorker } from '../../commerce/workers/payment-timeout.worker';
import { AddOrderPaidAtAndEmail1796700200000 } from '../../../database/migrations/1796700200000-AddOrderPaidAtAndEmail';
import { Account } from '../../identity/entities/account.entity';
import { Role } from '../../identity/entities/role.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { InventoryService } from '../../inventory/services/inventory.service';
import { CartItem } from '../../shopping/entities/cart-item.entity';
import { Cart } from '../../shopping/entities/cart.entity';
import { Favorite } from '../../shopping/entities/favorite.entity';
import { ProductView } from '../../shopping/entities/product-view.entity';
import { ShoppingService } from '../../shopping/services/shopping.service';
import { AdminAuditLog } from '../../system/entities/admin-audit-log.entity';
import { IdempotencyRecord } from '../../system/entities/idempotency-record.entity';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { PaymentTransaction } from '../entities/payment-transaction.entity';
import { PaymentWebhookEvent } from '../entities/payment-webhook-event.entity';
import { WalletTransaction } from '../entities/wallet-transaction.entity';
import { Wallet } from '../entities/wallet.entity';
import { PaymentWebhookEventStatus } from '../enums/payment-webhook-event-status.enum';
import { DepositService } from './deposit.service';
import { DirectPaymentHandler } from './direct-payment-handler.service';
import { FinanceService } from './finance.service';
import { BankTransaction, SepayClientService } from './sepay-client.service';

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const sepayConfig: SepayConfig = {
  webhookApiKey: 'it-webhook-key',
  apiToken: '',
  apiBaseUrl: 'https://my.sepay.vn',
  qrBaseUrl: 'https://qr.sepay.vn/img',
  bankCode: 'MBBank',
  accountNumber: '0123456789',
  accountHolder: 'TEST HOLDER',
  paymentPrefix: 'MMO',
  autoSyncIntervalMs: 0,
  depositMinAmount: 10000,
  depositMaxAmount: 1_000_000_000,
  depositExpiresMinutes: 30,
  maxPendingDeposits: 5,
};

/** Nạp mọi class export từ các file khớp đuôi trong cây thư mục. */
type EntityClass = new (...args: never[]) => unknown;

function loadClasses(root: string, suffix: RegExp): EntityClass[] {
  const found: EntityClass[] = [];
  for (const name of readdirSync(root)) {
    const full = join(root, name);
    if (statSync(full).isDirectory()) {
      found.push(...loadClasses(full, suffix));
    } else if (suffix.test(name) && !name.endsWith('.spec.ts')) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(full) as Record<string, unknown>;
      for (const value of Object.values(mod)) {
        if (typeof value === 'function') found.push(value as EntityClass);
      }
    }
  }
  return found;
}

interface CapturedJob {
  queue: string;
  name: string;
  data: Record<string, unknown>;
  opts?: Record<string, unknown>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describeDb('SePay Direct order flow (real Postgres)', () => {
  let dataSource: DataSource;
  let finance: FinanceService;
  let deposits: DepositService;
  let commerce: CommerceService;
  let timeoutWorker: PaymentTimeoutWorker;
  let deliveryWorker: OrderDeliveryWorker;
  let crypto: CryptoService;
  let userRoleId: string;
  let adminId: string;
  let bankTxSeq = 5_000_000;
  const jobs: CapturedJob[] = [];

  const fakeQueue = (queue: string) => ({
    add: (name: string, data: Record<string, unknown>, opts?: object) => {
      jobs.push({ queue, name, data, opts: opts as Record<string, unknown> });
      return Promise.resolve();
    },
  });

  const deliverJobsFor = (orderId: string) =>
    jobs.filter(
      (job) => job.name === 'deliver-order' && job.data.orderId === orderId,
    );

  async function createAccount() {
    const account = await dataSource.getRepository(Account).save({
      roleId: userRoleId,
      email: `it-${randomUUID()}@example.com`,
      passwordHash: 'x',
      name: 'Integration User',
    });
    return account;
  }

  /** Tạo Kho (sản phẩm) + `units` tài khoản bán có giá, payload mã hóa. */
  async function seedStock(units: number, price = '50000') {
    const tag = randomUUID().slice(0, 8);
    const product = await dataSource.getRepository(Product).save({
      name: `Product ${tag}`,
      slug: `product-${tag}`,
      status: ProductStatus.ACTIVE,
    });
    const payloads: { username: string; password: string }[] = [];
    const accounts: InventoryItem[] = [];
    for (let i = 0; i < units; i += 1) {
      const payload = { username: `user-${tag}-${i}`, password: `pass-${i}` };
      payloads.push(payload);
      accounts.push(
        await dataSource.getRepository(InventoryItem).save({
          productId: product.id,
          price,
          encryptedPayload: crypto.encryptJson(payload),
          previewImages: ['https://example.test/preview.webp'],
          publicMetadata: { followerCount: 0, videoCount: 0, niche: 'it' },
          status: InventoryItemStatus.AVAILABLE,
        }),
      );
    }
    accounts.sort((x, y) => (x.id < y.id ? -1 : 1));
    return { product, accounts, payloads };
  }

  /** Bỏ đúng các tài khoản đã chọn vào giỏ (mỗi tài khoản một dòng). */
  async function fillCartWith(accountId: string, inventoryItemIds: string[]) {
    const cartRepo = dataSource.getRepository(Cart);
    const cart =
      (await cartRepo.findOne({ where: { accountId } })) ??
      (await cartRepo.save({ accountId }));
    for (const inventoryItemId of inventoryItemIds) {
      await dataSource
        .getRepository(CartItem)
        .save({ cartId: cart.id, inventoryItemId });
    }
    return cart;
  }

  /** Bỏ `count` tài khoản AVAILABLE đầu tiên (theo id) của Kho vào giỏ. */
  async function fillCart(accountId: string, productId: string, count: number) {
    const available = await dataSource.getRepository(InventoryItem).find({
      where: { productId, status: InventoryItemStatus.AVAILABLE },
      order: { id: 'ASC' },
      take: count,
    });
    return fillCartWith(
      accountId,
      available.map((item) => item.id),
    );
  }

  async function checkoutDirectCurrentCart(
    accountId: string,
    email = `buyer-${randomUUID()}@example.com`,
  ) {
    const res = (await commerce.checkoutDirect(
      accountId,
      { email, paymentMethod: PaymentMethod.SEPAY_DIRECT },
      randomUUID(),
    )) as {
      orderId: string;
      paymentCode: string;
      totalAmount: string;
    };
    return { ...res, email };
  }

  async function directCheckout(
    accountId: string,
    productId: string,
    count: number,
    email?: string,
  ) {
    await fillCart(accountId, productId, count);
    return checkoutDirectCurrentCart(accountId, email);
  }

  const nextBankTx = (
    overrides: Partial<BankTransaction> = {},
  ): BankTransaction => {
    const id = String(bankTxSeq++);
    return {
      providerEventId: id,
      transferType: 'in',
      amount: '50000.0000',
      code: null,
      content: null,
      referenceCode: `FT${id}`,
      accountNumber: sepayConfig.accountNumber,
      transactionDate: '2026-10-23 10:00:00',
      raw: { id: Number(id) },
      ...overrides,
    };
  };

  /** Chuyển khoản chỉ có mã trong nội dung (không có field `code`). */
  const transferFor = (
    order: { paymentCode: string; totalAmount: string },
    overrides: Partial<BankTransaction> = {},
  ) =>
    nextBankTx({
      amount: order.totalAmount,
      content: `Thanh toan don hang ${order.paymentCode} FT`,
      ...overrides,
    });

  const orderRow = (id: string) =>
    dataSource.getRepository(Order).findOneOrFail({ where: { id } });

  async function unitsOf(orderId: string) {
    const items = await dataSource
      .getRepository(OrderItem)
      .find({ where: { orderId } });
    const units = await dataSource.getRepository(InventoryItem).find({
      where: items.map((item) => ({ orderItemId: item.id })),
    });
    return { items, units };
  }

  async function unitsOfProduct(productId: string) {
    return dataSource.getRepository(InventoryItem).find({
      where: { productId },
      order: { id: 'ASC' },
    });
  }

  async function walletTxCountForOrder(orderId: string) {
    const [row] = await dataSource.query<{ n: number }[]>(
      'SELECT COUNT(*)::int AS n FROM wallet_transactions WHERE order_id = $1',
      [orderId],
    );
    return row.n;
  }

  async function walletTxCountForAccount(accountId: string) {
    const [row] = await dataSource.query<{ n: number }[]>(
      `SELECT COUNT(*)::int AS n FROM wallet_transactions wt
       JOIN wallets w ON w.id = wt.wallet_id WHERE w.account_id = $1`,
      [accountId],
    );
    return row.n;
  }

  async function expireNow(orderId: string) {
    await dataSource.query(
      `UPDATE orders SET expires_at = now() - interval '1 minute' WHERE id = $1`,
      [orderId],
    );
    timeoutWorker.requestResync();
  }

  async function payOrder(order: { paymentCode: string; totalAmount: string }) {
    return deposits.ingestBankTransaction(transferFor(order), 'WEBHOOK');
  }

  beforeAll(async () => {
    const root = join(__dirname, '../../..');
    const reset = new DataSource({ type: 'postgres', url: DATABASE_URL });
    await reset.initialize();
    await reset.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await reset.destroy();

    dataSource = new DataSource({
      type: 'postgres',
      url: DATABASE_URL,
      entities: loadClasses(join(root, 'modules'), /\.entity\.ts$/),
      migrations: loadClasses(join(root, 'database/migrations'), /\.ts$/),
      migrationsRun: true,
      synchronize: false,
      extra: { max: 30 },
    });
    await dataSource.initialize();

    const role = await dataSource
      .getRepository(Role)
      .save({ code: 'USER', name: 'User' });
    userRoleId = role.id;
    const admin = await dataSource.getRepository(Account).save({
      roleId: userRoleId,
      email: `admin-${randomUUID()}@example.com`,
      passwordHash: 'x',
      name: 'Integration Admin',
    });
    adminId = admin.id;

    const config = {
      get: (key: string) =>
        key === 'directPayment'
          ? { enabled: true, timeoutMinutes: 15 }
          : sepayConfig,
      getOrThrow: () => 'it-encryption-key',
    } as unknown as ConfigService;
    crypto = new CryptoService(config);
    const sepay = new SepayClientService(config);
    const idempotency = new IdempotencyService(
      dataSource.getRepository(IdempotencyRecord),
    );
    const audit = new AuditService(dataSource.getRepository(AdminAuditLog));
    finance = new FinanceService(
      dataSource.getRepository(Wallet),
      dataSource.getRepository(PaymentTransaction),
      dataSource.getRepository(WalletTransaction),
      dataSource,
      idempotency,
      crypto,
    );
    const shopping = new ShoppingService(
      dataSource.getRepository(Cart),
      dataSource.getRepository(CartItem),
      dataSource.getRepository(Favorite),
      dataSource.getRepository(ProductView),
      dataSource,
      {} as never,
    );
    const handler = new DirectPaymentHandler(
      fakeQueue('order-delivery') as never,
      fakeQueue('notification') as never,
      shopping,
    );
    deposits = new DepositService(
      dataSource.getRepository(PaymentTransaction),
      dataSource.getRepository(PaymentWebhookEvent),
      dataSource,
      finance,
      sepay,
      idempotency,
      audit,
      handler,
    );
    const catalogStub = {} as never;
    const inventory = new InventoryService(
      dataSource.getRepository(InventoryItem),
      crypto,
      catalogStub,
      audit,
    );
    commerce = new CommerceService(
      dataSource.getRepository(Voucher),
      dataSource.getRepository(Order),
      dataSource.getRepository(OrderItem),
      dataSource,
      shopping,
      finance,
      inventory,
      audit,
      idempotency,
      sepay,
      {} as never,
      config,
    );
    timeoutWorker = new PaymentTimeoutWorker(
      dataSource.getRepository(Order),
      inventory,
    );
    deliveryWorker = new OrderDeliveryWorker(dataSource, inventory);
  }, 120_000);

  afterAll(async () => {
    await dataSource?.destroy();
  });

  it('checkoutDirect of 2 carted accounts reserves exactly those 2 accounts', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(3);

    const order = await directCheckout(
      buyer.id,
      product.id,
      2,
      'who@buyer.test',
    );

    const row = await orderRow(order.orderId);
    expect(row).toMatchObject({
      accountId: buyer.id,
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      paymentMethod: PaymentMethod.SEPAY_DIRECT,
      email: 'who@buyer.test',
      paidAt: null,
      totalAmount: '100000.0000',
    });
    const { items, units } = await unitsOf(order.orderId);
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.quantity === 1)).toBe(true);
    expect(items.every((item) => item.variantName === null)).toBe(true);
    expect(units).toHaveLength(2);
    expect(
      units.every(
        (unit) =>
          unit.status === InventoryItemStatus.RESERVED &&
          items.some((item) => item.id === unit.orderItemId) &&
          unit.reservedUntil,
      ),
    ).toBe(true);
    const all = await unitsOfProduct(product.id);
    expect(
      all.filter((unit) => unit.status === InventoryItemStatus.AVAILABLE),
    ).toHaveLength(1);
    expect(await walletTxCountForOrder(order.orderId)).toBe(0);
  });

  it('pays via webhook (code only in content), delivers and exposes decrypted goods to the owner', async () => {
    const buyer = await createAccount();
    const { product, payloads } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);

    const outcome = await payOrder(order);
    expect(outcome).toMatchObject({
      status: PaymentWebhookEventStatus.PROCESSED,
      duplicate: false,
    });

    const paid = await orderRow(order.orderId);
    expect(paid).toMatchObject({
      status: OrderStatus.PROCESSING,
      paymentStatus: PaymentStatus.PAID,
    });
    expect(paid.paidAt).toBeInstanceOf(Date);
    const { units } = await unitsOf(order.orderId);
    expect(units).toHaveLength(2);
    expect(
      units.every(
        (unit) =>
          unit.status === InventoryItemStatus.SOLD &&
          unit.soldAt instanceof Date &&
          unit.reservedUntil === null,
      ),
    ).toBe(true);

    const event = await dataSource
      .getRepository(PaymentWebhookEvent)
      .findOneOrFail({ where: { id: outcome.eventId } });
    expect(event.status).toBe(PaymentWebhookEventStatus.PROCESSED);
    expect(event.paymentCode).toBe(order.paymentCode);
    expect(event.walletTransactionId).toBeNull();

    expect(await walletTxCountForOrder(order.orderId)).toBe(0);
    expect(await walletTxCountForAccount(buyer.id)).toBe(0);
    const report = await finance.reconcile();
    expect(report.eventsWithoutLedger).toEqual([]);
    expect(report.ok).toBe(true);

    const delivery = deliverJobsFor(order.orderId);
    expect(delivery).toHaveLength(1);
    expect(delivery[0].opts).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000 },
    });
    const notification = jobs.filter(
      (job) =>
        job.queue === 'notification' &&
        job.data.productName?.toString().startsWith('Product '),
    );
    expect(JSON.stringify(notification)).not.toContain(order.email);
    expect(notification.at(-1)?.data.customerName).toBe('Khách hàng');

    // Trước khi worker chạy, chủ đơn chưa đọc được hàng.
    const before = await commerce.getOrder(buyer.id, order.orderId);
    expect(before.order.items[0]).not.toHaveProperty('deliveryPayload');

    await deliveryWorker.processOrderDelivery({
      data: { orderId: order.orderId },
    } as never);
    const completed = await orderRow(order.orderId);
    expect(completed.status).toBe(OrderStatus.COMPLETED);
    expect(completed.deliveredAt).toBeInstanceOf(Date);

    const view = await commerce.getOrder(buyer.id, order.orderId);
    const delivered = view.order.items[0].deliveryPayload as {
      username: string;
      password: string;
    }[];
    expect(delivered).toHaveLength(2);
    expect(
      [...delivered].sort((a, b) => a.username.localeCompare(b.username)),
    ).toEqual(
      [...payloads].sort((a, b) => a.username.localeCompare(b.username)),
    );

    // Chạy lại worker là no-op.
    await deliveryWorker.processOrderDelivery({
      data: { orderId: order.orderId },
    } as never);
    expect((await orderRow(order.orderId)).deliveredAt).toEqual(
      completed.deliveredAt,
    );
  });

  it('does not sell or deliver twice for a duplicate webhook or a second transfer', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    const tx = transferFor(order);

    const first = await deposits.ingestBankTransaction({ ...tx }, 'WEBHOOK');
    const { units: soldUnits } = await unitsOf(order.orderId);
    const replay = await deposits.ingestBankTransaction({ ...tx }, 'WEBHOOK');
    expect(replay).toMatchObject({ eventId: first.eventId, duplicate: true });

    const second = await deposits.ingestBankTransaction(
      transferFor(order),
      'WEBHOOK',
    );
    expect(second.status).toBe(PaymentWebhookEventStatus.NEEDS_REVIEW);
    const event = await dataSource
      .getRepository(PaymentWebhookEvent)
      .findOneOrFail({ where: { id: second.eventId } });
    expect(event.reason).toBe('DIRECT_PAYMENT_ALREADY_PROCESSED');

    expect(deliverJobsFor(order.orderId)).toHaveLength(1);
    const { units } = await unitsOf(order.orderId);
    expect(units.map((u) => u.soldAt?.getTime()).sort()).toEqual(
      soldUnits.map((u) => u.soldAt?.getTime()).sort(),
    );
    expect(units.every((u) => u.status === InventoryItemStatus.SOLD)).toBe(
      true,
    );
    expect(await walletTxCountForOrder(order.orderId)).toBe(0);
  });

  it('removes only the purchased accounts from the cart after payment', async () => {
    const buyer = await createAccount();
    const { product, accounts } = await seedStock(5);
    const { accounts: otherAccounts } = await seedStock(1);
    const order = await directCheckout(buyer.id, product.id, 2);
    const cart = await dataSource
      .getRepository(Cart)
      .findOneOrFail({ where: { accountId: buyer.id } });
    const cartItems = dataSource.getRepository(CartItem);
    // Khách thêm sau khi tạo đơn: một tài khoản khác cùng Kho và một tài khoản Kho khác.
    await fillCartWith(buyer.id, [accounts[2].id, otherAccounts[0].id]);

    const outcome = await payOrder(order);
    expect(outcome.status).toBe(PaymentWebhookEventStatus.PROCESSED);

    const rows = await cartItems.find({ where: { cartId: cart.id } });
    expect(rows.map((row) => row.inventoryItemId).sort()).toEqual(
      [accounts[2].id, otherAccounts[0].id].sort(),
    );
  });

  it('paying for B keeps A in the cart and A stays sellable', async () => {
    const buyer = await createAccount();
    const { accounts } = await seedStock(2);
    const [a, bAccount] = accounts;
    await fillCartWith(buyer.id, [a.id, bAccount.id]);
    // Chỉ mua B: bỏ A khỏi giỏ lúc tạo đơn rồi thêm lại sau.
    const cart = await dataSource
      .getRepository(Cart)
      .findOneOrFail({ where: { accountId: buyer.id } });
    await dataSource
      .getRepository(CartItem)
      .delete({ cartId: cart.id, inventoryItemId: a.id });
    const order = await checkoutDirectCurrentCart(buyer.id);
    await fillCartWith(buyer.id, [a.id]);

    await payOrder(order);

    const repo = dataSource.getRepository(InventoryItem);
    expect((await repo.findOneByOrFail({ id: bAccount.id })).status).toBe(
      InventoryItemStatus.SOLD,
    );
    const aRow = await repo.findOneByOrFail({ id: a.id });
    expect(aRow.status).toBe(InventoryItemStatus.AVAILABLE);
    expect(aRow.orderItemId).toBeNull();
    const rows = await dataSource
      .getRepository(CartItem)
      .find({ where: { cartId: cart.id } });
    expect(rows.map((row) => row.inventoryItemId)).toEqual([a.id]);
  });

  it('empties the cart when every carted account was bought', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    await payOrder(order);
    const cart = await dataSource
      .getRepository(Cart)
      .findOneOrFail({ where: { accountId: buyer.id } });
    expect(
      await dataSource.getRepository(CartItem).count({
        where: { cartId: cart.id },
      }),
    ).toBe(0);
  });

  it('leaves the cart untouched on timeout and on an amount mismatch', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    const cart = await dataSource
      .getRepository(Cart)
      .findOneOrFail({ where: { accountId: buyer.id } });
    const cartRows = () =>
      dataSource
        .getRepository(CartItem)
        .find({ where: { cartId: cart.id } })
        .then((rows) => rows.map((r) => r.inventoryItemId).sort());
    const expected = await cartRows();
    expect(expected).toHaveLength(2);

    await deposits.ingestBankTransaction(
      transferFor(order, { amount: '99999.0000' }),
      'WEBHOOK',
    );
    expect(await cartRows()).toEqual(expected);

    await expireNow(order.orderId);
    await timeoutWorker.handleExpiredOrders();
    const late = await payOrder(order);
    expect(late.status).toBe(PaymentWebhookEventStatus.NEEDS_REVIEW);
    expect(await cartRows()).toEqual(expected);
  });

  it('sends an amount mismatch to review and changes nothing', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);

    const outcome = await deposits.ingestBankTransaction(
      transferFor(order, { amount: '99999.0000' }),
      'WEBHOOK',
    );
    expect(outcome.status).toBe(PaymentWebhookEventStatus.NEEDS_REVIEW);
    const event = await dataSource
      .getRepository(PaymentWebhookEvent)
      .findOneOrFail({ where: { id: outcome.eventId } });
    expect(event.reason).toBe('DIRECT_PAYMENT_AMOUNT_MISMATCH');

    expect(await orderRow(order.orderId)).toMatchObject({
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      paidAt: null,
    });
    const { units } = await unitsOf(order.orderId);
    expect(units).toHaveLength(2);
    expect(units.every((u) => u.status === InventoryItemStatus.RESERVED)).toBe(
      true,
    );
    expect(deliverJobsFor(order.orderId)).toHaveLength(0);
  });

  it('sends the payment to review when a line lost its reserved units', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    const { units } = await unitsOf(order.orderId);
    await dataSource
      .getRepository(InventoryItem)
      .update(units[0].id, { status: InventoryItemStatus.VOID });

    const outcome = await payOrder(order);
    expect(outcome.status).toBe(PaymentWebhookEventStatus.NEEDS_REVIEW);
    const event = await dataSource
      .getRepository(PaymentWebhookEvent)
      .findOneOrFail({ where: { id: outcome.eventId } });
    expect(event.reason).toBe('DIRECT_PAYMENT_INVENTORY_UNAVAILABLE');
    expect(await orderRow(order.orderId)).toMatchObject({
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
    });
    const after = await unitsOf(order.orderId);
    expect(after.units.map((u) => u.status).sort()).toEqual([
      InventoryItemStatus.RESERVED,
      InventoryItemStatus.VOID,
    ]);
  });

  it('timeout cancels the order and frees both units; a late payment goes to review', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    await expireNow(order.orderId);

    await timeoutWorker.handleExpiredOrders();

    expect(await orderRow(order.orderId)).toMatchObject({
      status: OrderStatus.CANCELLED,
      paymentStatus: PaymentStatus.FAILED,
    });
    const freed = await unitsOfProduct(product.id);
    expect(freed).toHaveLength(2);
    expect(
      freed.every(
        (unit) =>
          unit.status === InventoryItemStatus.AVAILABLE &&
          unit.orderItemId === null &&
          unit.reservedUntil === null,
      ),
    ).toBe(true);
    expect(
      await dataSource.getRepository(AdminAuditLog).count({
        where: { action: 'ORDER_CANCELLED_TIMEOUT' },
      }),
    ).toBe(0);

    const late = await payOrder(order);
    expect(late.status).toBe(PaymentWebhookEventStatus.NEEDS_REVIEW);
    const event = await dataSource
      .getRepository(PaymentWebhookEvent)
      .findOneOrFail({ where: { id: late.eventId } });
    expect(event.reason).toBe('DIRECT_PAYMENT_LATE');
    expect((await orderRow(order.orderId)).status).toBe(OrderStatus.CANCELLED);
    expect(
      (await unitsOfProduct(product.id)).every(
        (unit) => unit.status === InventoryItemStatus.AVAILABLE,
      ),
    ).toBe(true);
  });

  it('a stale timeout never overwrites an order that was paid in the meantime', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    await payOrder(order);
    await expireNow(order.orderId);

    const cancelled = await (
      timeoutWorker as unknown as {
        cancelExpiredOrder(id: string): Promise<boolean>;
      }
    ).cancelExpiredOrder(order.orderId);

    expect(cancelled).toBe(false);
    expect(await orderRow(order.orderId)).toMatchObject({
      status: OrderStatus.PROCESSING,
      paymentStatus: PaymentStatus.PAID,
    });
    expect(
      (await unitsOf(order.orderId)).units.every(
        (unit) => unit.status === InventoryItemStatus.SOLD,
      ),
    ).toBe(true);
  });

  it('webhook and timeout racing on an expiring order end in a consistent state', async () => {
    const attempts = 6;
    const raced: {
      order: Awaited<ReturnType<typeof directCheckout>>;
      productId: string;
      outcome?: { eventId: string; status: PaymentWebhookEventStatus };
    }[] = [];
    for (let i = 0; i < attempts; i += 1) {
      const { product } = await seedStock(2);
      // Mỗi lần dùng tài khoản riêng: checkoutDirect không xóa giỏ hàng.
      const buyer = await createAccount();
      const order = await directCheckout(buyer.id, product.id, 2);
      raced.push({ order, productId: product.id });
    }

    await Promise.all(
      raced.map(async (entry, index) => {
        await dataSource.query(
          `UPDATE orders SET expires_at = now() + interval '250 milliseconds' WHERE id = $1`,
          [entry.order.orderId],
        );
        timeoutWorker.requestResync();
        const webhook = (async () => {
          await sleep(180 + index * 20);
          entry.outcome = await payOrder(entry.order);
        })();
        const cron = (async () => {
          await sleep(260 + index * 15);
          await timeoutWorker.handleExpiredOrders();
        })();
        await Promise.all([webhook, cron]);
      }),
    );
    await timeoutWorker.handleExpiredOrders();

    for (const entry of raced) {
      const order = await orderRow(entry.order.orderId);
      const units = await unitsOfProduct(entry.productId);
      expect(units).toHaveLength(2);
      if (order.paymentStatus === PaymentStatus.PAID) {
        expect(order.status).toBe(OrderStatus.PROCESSING);
        expect(entry.outcome?.status).toBe(PaymentWebhookEventStatus.PROCESSED);
        expect(units.every((u) => u.status === InventoryItemStatus.SOLD)).toBe(
          true,
        );
        expect(deliverJobsFor(order.id)).toHaveLength(1);
      } else {
        expect(order.status).toBe(OrderStatus.CANCELLED);
        expect(order.paymentStatus).toBe(PaymentStatus.FAILED);
        expect(entry.outcome?.status).toBe(
          PaymentWebhookEventStatus.NEEDS_REVIEW,
        );
        expect(
          units.every(
            (u) =>
              u.status === InventoryItemStatus.AVAILABLE &&
              u.orderItemId === null,
          ),
        ).toBe(true);
        expect(deliverJobsFor(order.id)).toHaveLength(0);
      }
    }
  });

  it('does not deliver an order that was refunded before the worker ran, and refunds manually without a wallet', async () => {
    const buyer = await createAccount();
    const { product } = await seedStock(2);
    const order = await directCheckout(buyer.id, product.id, 2);
    await payOrder(order);

    await expect(
      commerce.refundOrder(order.orderId, {}, randomUUID(), adminId),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'MANUAL_REFUND_DETAILS_REQUIRED',
      }) as unknown,
    });

    const refunded = await commerce.refundOrder(
      order.orderId,
      { reason: 'Customer asked', bankReference: 'FT-REFUND-1' },
      randomUUID(),
      adminId,
    );
    expect(refunded.order).toMatchObject({
      status: OrderStatus.REFUNDED,
      paymentStatus: PaymentStatus.REFUNDED,
      refundedAmount: order.totalAmount,
    });
    expect(await walletTxCountForOrder(order.orderId)).toBe(0);
    expect(await walletTxCountForAccount(buyer.id)).toBe(0);

    await deliveryWorker.processOrderDelivery({
      data: { orderId: order.orderId },
    } as never);
    expect(await orderRow(order.orderId)).toMatchObject({
      status: OrderStatus.REFUNDED,
      paymentStatus: PaymentStatus.REFUNDED,
      deliveredAt: null,
    });

    const report = await finance.reconcile();
    expect(report.eventsWithoutLedger).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it('wallet checkout still sells units, debits the wallet and delivers immediately', async () => {
    const buyer = await createAccount();
    const { product, payloads } = await seedStock(2);
    await dataSource.transaction((manager) =>
      finance.credit(manager, {
        accountId: buyer.id,
        amount: '500000',
        currency: 'VND',
        purpose: 'MANUAL_DEPOSIT',
        idempotencyKey: `it-fund:${randomUUID()}`,
      }),
    );
    await fillCart(buyer.id, product.id, 2);

    const res = (await commerce.checkout(buyer.id, {}, randomUUID())) as {
      order: { id: string };
    };

    expect(res.order).toMatchObject({
      status: OrderStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      totalAmount: '100000.0000',
    });
    const { units } = await unitsOf(res.order.id);
    expect(units).toHaveLength(2);
    expect(units.every((u) => u.status === InventoryItemStatus.SOLD)).toBe(
      true,
    );
    const wallet = await dataSource
      .getRepository(Wallet)
      .findOneOrFail({ where: { accountId: buyer.id } });
    expect(wallet.balance).toBe('400000.0000');
    expect(await walletTxCountForOrder(res.order.id)).toBe(1);

    const view = await commerce.getOrder(buyer.id, res.order.id);
    const delivered = view.order.items.flatMap(
      (item) => item.deliveryPayload as { username: string }[],
    );
    expect(delivered.map((d) => d.username).sort()).toEqual(
      payloads.map((p) => p.username).sort(),
    );
    const report = await finance.reconcile();
    expect(report.ok).toBe(true);
  });

  it('wallet checkout fails as a whole when one carted account was already sold', async () => {
    const buyer = await createAccount();
    const { accounts } = await seedStock(2);
    await dataSource.transaction((manager) =>
      finance.credit(manager, {
        accountId: buyer.id,
        amount: '500000',
        currency: 'VND',
        purpose: 'MANUAL_DEPOSIT',
        idempotencyKey: `it-fund:${randomUUID()}`,
      }),
    );
    await fillCartWith(
      buyer.id,
      accounts.map((item) => item.id),
    );
    await dataSource
      .getRepository(InventoryItem)
      .update(
        { id: accounts[0].id },
        { status: InventoryItemStatus.SOLD, soldAt: new Date() },
      );

    await expect(
      commerce.checkout(buyer.id, {}, randomUUID()),
    ).rejects.toMatchObject({
      response: { errorCode: 'INVENTORY_NOT_AVAILABLE' },
    });

    const wallet = await dataSource
      .getRepository(Wallet)
      .findOneOrFail({ where: { accountId: buyer.id } });
    expect(wallet.balance).toBe('500000.0000');
    expect(
      (
        await dataSource
          .getRepository(InventoryItem)
          .findOneByOrFail({ id: accounts[1].id })
      ).status,
    ).toBe(InventoryItemStatus.AVAILABLE);
    expect(
      await dataSource.getRepository(Order).count({
        where: { accountId: buyer.id },
      }),
    ).toBe(0);
  });

  it('migration AddOrderPaidAtAndEmail reverts and re-applies cleanly', async () => {
    const columns = async () =>
      (
        await dataSource.query<{ column_name: string }[]>(
          `SELECT column_name FROM information_schema.columns
           WHERE table_name = 'orders' AND column_name IN ('paid_at', 'email')`,
        )
      )
        .map((row) => row.column_name)
        .sort();
    const migration = new AddOrderPaidAtAndEmail1796700200000();
    const runner = dataSource.createQueryRunner();
    try {
      expect(await columns()).toEqual(['email', 'paid_at']);
      await migration.down(runner);
      expect(await columns()).toEqual([]);
    } finally {
      await migration.up(runner);
      // Chạy lại lần nữa vẫn an toàn nhờ IF NOT EXISTS.
      await migration.up(runner);
      await runner.release();
    }
    expect(await columns()).toEqual(['email', 'paid_at']);
  });
});
