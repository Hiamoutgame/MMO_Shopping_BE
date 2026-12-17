// Removes data left by Playwright runs (prefix e2e_) from the database in .env.
//
//   node scripts/cleanup-e2e-neon.mjs            dry run: deletes, prints counts, ROLLBACK
//   node scripts/cleanup-e2e-neon.mjs --commit   same, then COMMIT
//
// Everything runs in one transaction. Every deleted row is written to a JSON
// backup file first. The run aborts if any order of a non-e2e account touches
// e2e goods or vouchers.
import { writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

const commit = process.argv.includes('--commit');
const env = dotenv.parse(readFileSync('.env'));
const client = new pg.Client({ connectionString: env.DATABASE_URL });

const SETS = `
  CREATE TEMP TABLE x_acc ON COMMIT DROP AS
    SELECT id FROM accounts WHERE email LIKE 'e2e\\_%@example.test';
  CREATE TEMP TABLE x_prod ON COMMIT DROP AS
    SELECT id FROM products WHERE slug LIKE 'e2e-%' OR slug LIKE 'buff-e2e-%';
  CREATE TEMP TABLE x_voucher ON COMMIT DROP AS
    SELECT id FROM vouchers WHERE code LIKE 'E2E\\_%';
  CREATE TEMP TABLE x_order ON COMMIT DROP AS
    SELECT o.id, o.account_id FROM orders o
    WHERE o.account_id IN (SELECT id FROM x_acc)
       OR o.voucher_id IN (SELECT id FROM x_voucher)
       OR o.id IN (SELECT order_id FROM order_items WHERE product_id IN (SELECT id FROM x_prod));
  CREATE TEMP TABLE x_order_item ON COMMIT DROP AS
    SELECT id FROM order_items WHERE order_id IN (SELECT id FROM x_order);
  CREATE TEMP TABLE x_wallet ON COMMIT DROP AS
    SELECT id FROM wallets WHERE account_id IN (SELECT id FROM x_acc);
  CREATE TEMP TABLE x_payment ON COMMIT DROP AS
    SELECT id FROM payment_transactions WHERE account_id IN (SELECT id FROM x_acc);
  CREATE TEMP TABLE x_ledger ON COMMIT DROP AS
    SELECT id FROM wallet_transactions
    WHERE wallet_id IN (SELECT id FROM x_wallet)
       OR order_id IN (SELECT id FROM x_order)
       OR payment_transaction_id IN (SELECT id FROM x_payment);
`;

const in_ = (column, set) => `${column} IN (SELECT id FROM ${set})`;

// Order matters: children before parents.
const STEPS = [
  ['payment_webhook_events', `${in_('payment_transaction_id', 'x_payment')} OR ${in_('wallet_transaction_id', 'x_ledger')} OR provider_event_id LIKE 'e2e\\_%'`],
  ['wallet_transactions', in_('id', 'x_ledger')],
  ['payment_transactions', in_('id', 'x_payment')],
  ['warranty_claims', `${in_('account_id', 'x_acc')} OR ${in_('order_item_id', 'x_order_item')}`],
  ['support_code_requests', `${in_('account_id', 'x_acc')} OR ${in_('order_id', 'x_order')}`],
  ['support_messages', in_('sender_account_id', 'x_acc')],
  ['support_tickets', in_('account_id', 'x_acc')],
  ['voucher_redemptions', `${in_('order_id', 'x_order')} OR ${in_('account_id', 'x_acc')} OR ${in_('voucher_id', 'x_voucher')}`],
  ['inventory_items', `${in_('product_id', 'x_prod')} OR ${in_('order_item_id', 'x_order_item')}`],
  ['orders', in_('id', 'x_order')],
  ['product_views', `${in_('product_id', 'x_prod')} OR ${in_('account_id', 'x_acc')}`],
  ['products', in_('id', 'x_prod')],
  ['vouchers', in_('id', 'x_voucher')],
  ['carts', in_('account_id', 'x_acc')],
  ['wallets', in_('id', 'x_wallet')],
  ['auth_sessions', in_('account_id', 'x_acc')],
  ['admin_audit_logs', in_('admin_account_id', 'x_acc')],
  ['accounts', in_('id', 'x_acc')],
];

await client.connect();
const backup = {};
try {
  await client.query('BEGIN');
  await client.query(SETS);

  const { rows: foreign } = await client.query(
    'SELECT count(*)::int AS n FROM x_order WHERE account_id NOT IN (SELECT id FROM x_acc)',
  );
  if (foreign[0].n > 0) {
    throw new Error(`${foreign[0].n} order(s) of real accounts touch e2e goods or vouchers; aborting.`);
  }

  await client.query(
    'ALTER TABLE wallet_transactions DISABLE TRIGGER trg_wallet_transactions_append_only',
  );
  for (const [table, where] of STEPS) {
    const { rows } = await client.query(`DELETE FROM ${table} WHERE ${where} RETURNING *`);
    backup[table] = rows;
    console.log(`${table}: ${rows.length}`);
  }
  await client.query(
    'ALTER TABLE wallet_transactions ENABLE TRIGGER trg_wallet_transactions_append_only',
  );

  const file = path.resolve(
    '..',
    `neon-e2e-backup-${new Date().toISOString().replace(/[:.]/g, '-')}${commit ? '' : '-dryrun'}.json`,
  );
  writeFileSync(file, JSON.stringify(backup, null, 2));
  console.log(`backup: ${file}`);

  await client.query(commit ? 'COMMIT' : 'ROLLBACK');
  console.log(commit ? 'COMMITTED' : 'DRY RUN: rolled back, nothing deleted');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(`ROLLED BACK: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
