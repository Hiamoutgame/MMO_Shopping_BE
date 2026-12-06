import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Direct Payment Checkout Support
 * 
 * Thêm khả năng thanh toán trực tiếp (không qua nạp ví trước):
 * - orders.payment_method: Phân biệt WALLET vs SEPAY_DIRECT
 * - orders.expires_at: Thời hạn thanh toán (15 phút), sau đó auto-cancel
 * - orders.payment_code: Link order với SePay transaction để match webhook
 * 
 * Indexes:
 * - idx_orders_pending_expires: Cho PaymentTimeoutWorker query orders cần cancel
 * - idx_orders_payment_code: Cho webhook lookup nhanh order từ payment code
 * 
 * Related: DIRECT_PAYMENT_FEATURE.md, POST_checkout_direct_payment.md
 */
export class AddDirectPaymentSupport1793000000000 implements MigrationInterface {
  name = 'AddDirectPaymentSupport1793000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add payment_method column
    await queryRunner.query(`
      ALTER TABLE "orders" 
      ADD COLUMN "payment_method" VARCHAR(50)
    `);

    // Add expires_at column for direct payment timeout
    await queryRunner.query(`
      ALTER TABLE "orders" 
      ADD COLUMN "expires_at" TIMESTAMPTZ
    `);

    // Add payment_code to link order with SePay transaction
    await queryRunner.query(`
      ALTER TABLE "orders" 
      ADD COLUMN "payment_code" VARCHAR(50)
    `);

    // Index for PaymentTimeoutWorker to find expired pending orders
    await queryRunner.query(`
      CREATE INDEX "idx_orders_pending_expires" 
      ON "orders"("expires_at") 
      WHERE "payment_status" = 'PENDING' AND "order_status" = 'PENDING'
    `);

    // Index for webhook to quickly lookup order by payment code
    await queryRunner.query(`
      CREATE INDEX "idx_orders_payment_code" 
      ON "orders"("payment_code") 
      WHERE "payment_code" IS NOT NULL
    `);

    // Add comment for documentation
    await queryRunner.query(`
      COMMENT ON COLUMN "orders"."payment_method" IS 'Payment method: WALLET (existing) or SEPAY_DIRECT (new direct payment)'
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "orders"."expires_at" IS 'Direct payment expiration time (15 minutes). NULL for wallet-based orders.'
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "orders"."payment_code" IS 'SePay payment code to match webhook. NULL for wallet-based orders.'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`
      DROP INDEX IF EXISTS "idx_orders_payment_code"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "idx_orders_pending_expires"
    `);

    // Drop columns
    await queryRunner.query(`
      ALTER TABLE "orders" 
      DROP COLUMN IF EXISTS "payment_code"
    `);

    await queryRunner.query(`
      ALTER TABLE "orders" 
      DROP COLUMN IF EXISTS "expires_at"
    `);

    await queryRunner.query(`
      ALTER TABLE "orders" 
      DROP COLUMN IF EXISTS "payment_method"
    `);
  }
}
