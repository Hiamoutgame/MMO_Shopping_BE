import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInventoryCostPriceAndImportPresets1796800100000 implements MigrationInterface {
  name = 'AddInventoryCostPriceAndImportPresets1796800100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "cost_price" numeric(19,4) NULL`,
    );

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "inventory_items"
        ADD CONSTRAINT "chk_inventory_items_cost_price_non_negative"
        CHECK ("cost_price" IS NULL OR "cost_price" >= 0);
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "chk_inventory_items_preview_images_not_empty"`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "inventory_import_presets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(120) NOT NULL,
        "source_name" varchar(120) NULL,
        "file_type" varchar(16) NOT NULL,
        "config" jsonb NOT NULL,
        "created_by_account_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_inventory_import_presets" PRIMARY KEY ("id"),
        CONSTRAINT "chk_inventory_import_presets_file_type" CHECK ("file_type" IN ('TXT', 'XLSX'))
      );
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_inventory_import_presets_name" ON "inventory_import_presets" ("name")`,
    );

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "inventory_import_presets"
        ADD CONSTRAINT "FK_inventory_import_presets_account"
        FOREIGN KEY ("created_by_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "inventory_import_presets" CASCADE`,
    );

    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "chk_inventory_items_cost_price_non_negative"`,
    );

    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP COLUMN IF EXISTS "cost_price"`,
    );

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "inventory_items"
        ADD CONSTRAINT "chk_inventory_items_preview_images_not_empty"
        CHECK (array_length(preview_images, 1) >= 1) NOT VALID;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
  }
}
