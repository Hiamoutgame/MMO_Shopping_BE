import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWalletLedgerReferenceColumns1796700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE wallet_transactions
        ADD COLUMN IF NOT EXISTS reason VARCHAR(500),
        ADD COLUMN IF NOT EXISTS created_by_account_id UUID,
        ADD COLUMN IF NOT EXISTS ref_type VARCHAR(60),
        ADD COLUMN IF NOT EXISTS ref_id VARCHAR(120)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_wallet_transactions_ref
      ON wallet_transactions (ref_type, ref_id)
      WHERE ref_type IS NOT NULL AND ref_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_transactions_deposit_bonus_ref
      ON wallet_transactions (ref_type, ref_id)
      WHERE purpose = 'DEPOSIT_BONUS' AND ref_type IS NOT NULL AND ref_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS uq_wallet_transactions_deposit_bonus_ref
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_wallet_transactions_ref
    `);
    await queryRunner.query(`
      ALTER TABLE wallet_transactions
        DROP COLUMN IF EXISTS ref_id,
        DROP COLUMN IF EXISTS ref_type,
        DROP COLUMN IF EXISTS created_by_account_id,
        DROP COLUMN IF EXISTS reason
    `);
  }
}
