import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Refactor Buff Tương Tác: Chuẩn hóa nghiệp vụ từ "mã mời game" sang "buff TikTok".
 * 
 * Changes:
 * 1. Rename table: chung_suc_participants → buff_requests
 * 2. Rename columns trong buff_requests:
 *    - code_hash → target_account_hash
 *    - encrypted_code → encrypted_target  
 *    - quantity → requested_quantity
 * 3. Add new columns trong buff_requests:
 *    - completed_quantity: int default 0
 *    - failed_quantity: int default 0
 *    - tools_results: jsonb nullable
 * 4. Update BuffCampaign:
 *    - Rename: target_quantity → max_quantity_per_order
 *    - Add: buff_type enum (VIEW, LIKE, FOLLOW, COMMENT, SHARE)
 * 5. Update enum: Add PARTIAL_SUCCESS status
 * 6. Update unique index name
 *
 * BREAKING CHANGE: Đây là refactor nghiệp vụ lớn, cần sync với FE.
 * 
 * Date: 2026-12-06
 * Author: Refactor theo spec REFACTOR_BUFF_TUONG_TAC.md
 */
export class RefactorBuffTuongTacSemantics1793100000000 implements MigrationInterface {
  name = 'RefactorBuffTuongTacSemantics1793100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Create BuffType enum
    await queryRunner.query(`
      CREATE TYPE "buff_type_enum" AS ENUM (
        'VIEW',
        'LIKE',
        'FOLLOW',
        'COMMENT',
        'SHARE'
      )
    `);

    // Step 2: Update BuffCampaign table
    // 2a. Add buff_type column
    await queryRunner.query(`
      ALTER TABLE "chung_suc_campaigns"
      ADD COLUMN "buff_type" "buff_type_enum" NOT NULL DEFAULT 'VIEW'
    `);

    // 2b. Rename target_quantity → max_quantity_per_order
    await queryRunner.query(`
      ALTER TABLE "chung_suc_campaigns"
      RENAME COLUMN "target_quantity" TO "max_quantity_per_order"
    `);

    // Step 3: Drop old unique index on participants (will recreate with new name later)
    await queryRunner.query(`
      DROP INDEX IF EXISTS "uq_chung_suc_participants_open_code"
    `);

    // Step 4: Rename chung_suc_participants table → buff_requests
    await queryRunner.query(`
      ALTER TABLE "chung_suc_participants"
      RENAME TO "buff_requests"
    `);

    // Step 5: Rename columns in buff_requests
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "code_hash" TO "target_account_hash"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "encrypted_code" TO "encrypted_target"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "quantity" TO "requested_quantity"
    `);

    // Step 6: Add new columns to buff_requests
    await queryRunner.addColumn(
      'buff_requests',
      new TableColumn({
        name: 'completed_quantity',
        type: 'int',
        default: 0,
        isNullable: false,
      }),
    );

    await queryRunner.addColumn(
      'buff_requests',
      new TableColumn({
        name: 'failed_quantity',
        type: 'int',
        default: 0,
        isNullable: false,
      }),
    );

    await queryRunner.addColumn(
      'buff_requests',
      new TableColumn({
        name: 'tools_results',
        type: 'jsonb',
        isNullable: true,
      }),
    );

    // Step 7: Update enum to add new statuses (CHECKING, PROCESSING, REJECTED, FAILED)
    // Convert enum to varchar temporarily
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" DROP DEFAULT
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" TYPE varchar(20) USING status::text
    `);

    // Now update data while in varchar state
    await queryRunner.query(`
      UPDATE "buff_requests"
      SET status = 'COMPLETED'
      WHERE status = 'SUCCESS'
    `);

    // Drop old enum type
    await queryRunner.query(`
      DROP TYPE IF EXISTS "chung_suc_participant_status_enum"
    `);

    // Create new enum with all RequestStatus values
    await queryRunner.query(`
      CREATE TYPE "buff_request_status_enum" AS ENUM (
        'PENDING',
        'CHECKING',
        'PROCESSING',
        'COMPLETED',
        'PARTIAL_SUCCESS',
        'FAILED',
        'CANCELLED',
        'REJECTED'
      )
    `);

    // Convert back to enum
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" TYPE "buff_request_status_enum" USING status::"buff_request_status_enum"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" SET DEFAULT 'PENDING'
    `);

    // Step 8: Recreate unique index with new table/column names
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_buff_requests_processing_target"
      ON "buff_requests" ("campaign_id", "target_account_hash")
      WHERE status IN ('PENDING', 'CHECKING', 'PROCESSING')
    `);

    // Step 9: Update regular index name
    await queryRunner.query(`
      DROP INDEX IF EXISTS "idx_chung_suc_participants_status"
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_buff_requests_status"
      ON "buff_requests" ("status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse order of up()

    // Step 9 reverse: Revert index names
    await queryRunner.query(`DROP INDEX "idx_buff_requests_status"`);
    await queryRunner.query(`
      CREATE INDEX "idx_chung_suc_participants_status"
      ON "buff_requests" ("status")
    `);

    // Step 8 reverse: Drop new unique index
    await queryRunner.query(`DROP INDEX "uq_buff_requests_processing_target"`);

    // Step 7 reverse: Revert enum
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" DROP DEFAULT
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" TYPE varchar(20) USING status::text
    `);

    // Map COMPLETED back to SUCCESS
    await queryRunner.query(`
      UPDATE "buff_requests"
      SET status = 'SUCCESS'
      WHERE status = 'COMPLETED'
    `);

    await queryRunner.query(`
      DROP TYPE "buff_request_status_enum"
    `);

    await queryRunner.query(`
      CREATE TYPE "chung_suc_participant_status_enum" AS ENUM (
        'PENDING',
        'CHECKING',
        'PROCESSING',
        'SUCCESS',
        'PARTIAL_SUCCESS',
        'FAILED',
        'CANCELLED'
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" TYPE "chung_suc_participant_status_enum" USING status::"chung_suc_participant_status_enum"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      ALTER COLUMN "status" SET DEFAULT 'PENDING'
    `);

    // Step 6 reverse: Remove new columns
    await queryRunner.dropColumn('buff_requests', 'tools_results');
    await queryRunner.dropColumn('buff_requests', 'failed_quantity');
    await queryRunner.dropColumn('buff_requests', 'completed_quantity');

    // Step 5 reverse: Rename columns back
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "requested_quantity" TO "quantity"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "encrypted_target" TO "encrypted_code"
    `);

    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME COLUMN "target_account_hash" TO "code_hash"
    `);

    // Step 4 reverse: Rename table back
    await queryRunner.query(`
      ALTER TABLE "buff_requests"
      RENAME TO "chung_suc_participants"
    `);

    // Step 3 reverse: Recreate old unique index
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_chung_suc_participants_open_code"
      ON "chung_suc_participants" ("campaign_id", "code_hash")
      WHERE status IN ('PENDING', 'CHECKING', 'PROCESSING')
    `);

    // Step 2 reverse: Revert BuffCampaign changes
    await queryRunner.query(`
      ALTER TABLE "chung_suc_campaigns"
      RENAME COLUMN "max_quantity_per_order" TO "target_quantity"
    `);

    await queryRunner.query(`
      ALTER TABLE "chung_suc_campaigns"
      DROP COLUMN "buff_type"
    `);

    // Step 1 reverse: Drop BuffType enum
    await queryRunner.query(`DROP TYPE "buff_type_enum"`);
  }
}
