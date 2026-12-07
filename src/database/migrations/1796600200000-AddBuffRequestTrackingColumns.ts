import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBuffRequestTrackingColumns1796600200000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add new columns
    await queryRunner.query(`
      ALTER TABLE buff_requests
        ADD COLUMN external_order_id VARCHAR(100),
        ADD COLUMN platform VARCHAR(50)
    `);

    // Add constraints
    await queryRunner.query(`
      ALTER TABLE buff_requests
        ADD CONSTRAINT chk_buff_requests_completed_quantity_non_negative 
          CHECK (completed_quantity >= 0),
        ADD CONSTRAINT chk_buff_requests_failed_quantity_non_negative 
          CHECK (failed_quantity >= 0)
    `);

    // Add unique index for external_order_id
    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_buff_requests_external_order_id 
      ON buff_requests (external_order_id) 
      WHERE external_order_id IS NOT NULL
    `);

    // Add index for platform filtering
    await queryRunner.query(`
      CREATE INDEX idx_buff_requests_platform 
      ON buff_requests (platform) 
      WHERE platform IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`DROP INDEX idx_buff_requests_platform`);
    await queryRunner.query(`DROP INDEX uq_buff_requests_external_order_id`);

    // Drop constraints
    await queryRunner.query(
      `ALTER TABLE buff_requests DROP CONSTRAINT chk_buff_requests_failed_quantity_non_negative`,
    );
    await queryRunner.query(
      `ALTER TABLE buff_requests DROP CONSTRAINT chk_buff_requests_completed_quantity_non_negative`,
    );

    // Drop columns
    await queryRunner.query(`
      ALTER TABLE buff_requests
        DROP COLUMN platform,
        DROP COLUMN external_order_id
    `);
  }
}
