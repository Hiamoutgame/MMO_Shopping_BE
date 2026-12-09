import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserActivityLogs1796700100000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_activity_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        account_id UUID NULL,
        action VARCHAR(60) NOT NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(500) NULL,
        ref_type VARCHAR(60) NULL,
        ref_id VARCHAR(120) NULL,
        metadata JSONB NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_user_activity_logs_account_created
      ON user_activity_logs (account_id, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_user_activity_logs_ip_action_created
      ON user_activity_logs (ip_address, action, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_user_activity_logs_ip_action_created
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_user_activity_logs_account_created
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS user_activity_logs
    `);
  }
}
