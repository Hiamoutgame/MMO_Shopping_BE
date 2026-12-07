import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBuffCampaignPlatform1796600500000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add platform and external_service_id columns
    await queryRunner.query(`
      ALTER TABLE chung_suc_campaigns
        ADD COLUMN platform VARCHAR(50),
        ADD COLUMN external_service_id INT
    `);

    // Add index for platform filtering
    await queryRunner.query(`
      CREATE INDEX idx_chung_suc_campaigns_platform 
      ON chung_suc_campaigns (platform) 
      WHERE platform IS NOT NULL
    `);

    // Add index for external_service_id lookups
    await queryRunner.query(`
      CREATE INDEX idx_chung_suc_campaigns_external_service_id 
      ON chung_suc_campaigns (external_service_id) 
      WHERE external_service_id IS NOT NULL
    `);

    // Add unique constraint: one campaign per platform+buffType+externalServiceId
    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_chung_suc_campaigns_platform_service 
      ON chung_suc_campaigns (platform, buff_type, external_service_id) 
      WHERE platform IS NOT NULL 
        AND external_service_id IS NOT NULL 
        AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop unique index
    await queryRunner.query(
      `DROP INDEX uq_chung_suc_campaigns_platform_service`,
    );

    // Drop indexes
    await queryRunner.query(
      `DROP INDEX idx_chung_suc_campaigns_external_service_id`,
    );
    await queryRunner.query(`DROP INDEX idx_chung_suc_campaigns_platform`);

    // Drop columns
    await queryRunner.query(`
      ALTER TABLE chung_suc_campaigns
        DROP COLUMN external_service_id,
        DROP COLUMN platform
    `);
  }
}
