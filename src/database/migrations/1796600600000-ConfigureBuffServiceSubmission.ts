import { MigrationInterface, QueryRunner } from 'typeorm';

export class ConfigureBuffServiceSubmission1796600600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE chung_suc_campaigns
        ADD COLUMN external_service_type varchar(30),
        ADD COLUMN external_min_quantity integer,
        ADD COLUMN external_max_quantity integer
    `);
    await queryRunner.query(`
      ALTER TABLE buff_requests ADD COLUMN external_submission jsonb
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE buff_requests DROP COLUMN external_submission',
    );
    await queryRunner.query(`
      ALTER TABLE chung_suc_campaigns
        DROP COLUMN external_max_quantity,
        DROP COLUMN external_min_quantity,
        DROP COLUMN external_service_type
    `);
  }
}
