import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveSeasonsPackagesAndTestCampaigns1796800000000 implements MigrationInterface {
  name = 'RemoveSeasonsPackagesAndTestCampaigns1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Drop foreign keys, indexes, and columns referencing seasons/packages
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_season"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_package"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_season"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "season_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "package_id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "FK_products_season"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_season"`);
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN IF EXISTS "season_id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "chung_suc_campaigns" DROP CONSTRAINT IF EXISTS "FK_chung_suc_campaigns_season"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_chung_suc_campaigns_season"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chung_suc_campaigns" DROP COLUMN IF EXISTS "season_id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "price_rules" DROP COLUMN IF EXISTS "applicable_season_ids"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_rules" DROP COLUMN IF EXISTS "applicable_package_ids"`,
    );

    await queryRunner.query(
      `ALTER TABLE "price_tiers" DROP CONSTRAINT IF EXISTS "FK_price_tiers_season"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_price_tiers_product_season_role"`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_tiers_product_role" ON "price_tiers" ("product_id", "role_code")`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_tiers" DROP COLUMN IF EXISTS "season_id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "purchase_batches" DROP CONSTRAINT IF EXISTS "FK_purchase_batches_season"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_purchase_batches_season"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_batches" DROP COLUMN IF EXISTS "season_id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "profit_records" DROP CONSTRAINT IF EXISTS "FK_profit_records_season"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_profit_records_season_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "profit_records" DROP COLUMN IF EXISTS "season_id"`,
    );

    // 2. Drop tables in dependency order
    await queryRunner.query(`DROP TABLE IF EXISTS "coupon_packages" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "coupon_seasons" CASCADE`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "product_test_campaigns" CASCADE`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "package_products" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "packages" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "seasons" CASCADE`);

    // 3. Drop unused enums
    await queryRunner.query(`DROP TYPE IF EXISTS "test_campaign_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "season_status_enum"`);

    // 4. Seed / upsert the 2 fixed catalog categories
    await queryRunner.query(`
      INSERT INTO "categories" ("name", "slug", "description", "is_active", "deleted_at")
      VALUES
        ('Sản phẩm TikTok', 'san-pham-tiktok', 'Tài khoản và sản phẩm TikTok', true, NULL),
        ('Sản phẩm Buff tương tác', 'san-pham-buff-tuong-tac', 'Dịch vụ tăng tương tác mạng xã hội', true, NULL)
      ON CONFLICT ("slug") DO UPDATE SET
        "name" = EXCLUDED."name",
        "description" = COALESCE("categories"."description", EXCLUDED."description"),
        "is_active" = true,
        "deleted_at" = NULL,
        "updated_at" = now();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 1. Recreate enums safely
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "season_status_enum" AS ENUM (
          'DRAFT',
          'UPCOMING',
          'ACTIVE',
          'PAUSED',
          'ENDED',
          'ARCHIVED'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "test_campaign_status_enum" AS ENUM (
          'TESTING',
          'SUCCESS',
          'FAILED',
          'CONTINUE',
          'SCALE'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 2. Recreate seasons table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "seasons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(255) NOT NULL,
        "slug" varchar(255) NOT NULL,
        "description" text,
        "banner_url" varchar(500),
        "start_date" timestamptz NOT NULL,
        "end_date" timestamptz NOT NULL,
        "status" "season_status_enum" NOT NULL DEFAULT 'DRAFT',
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        CONSTRAINT "PK_seasons" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_seasons_slug" UNIQUE ("slug")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_seasons_status" ON "seasons" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_seasons_dates" ON "seasons" ("start_date", "end_date")`,
    );

    // 3. Recreate packages table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "packages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "season_id" uuid,
        "name" varchar(255) NOT NULL,
        "slug" varchar(255) NOT NULL,
        "description" text,
        "quantity" int NOT NULL,
        "display_price" numeric(19,4) NOT NULL,
        "unit_price" numeric(19,4) NOT NULL,
        "applicable_roles" jsonb NOT NULL,
        "sort_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "start_date" timestamptz,
        "end_date" timestamptz,
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        CONSTRAINT "PK_packages" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_packages_slug" UNIQUE ("slug")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_packages_season_active" ON "packages" ("season_id", "is_active")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_packages_active_sort" ON "packages" ("is_active", "sort_order")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "packages"
        ADD CONSTRAINT "FK_packages_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 4. Recreate package_products table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "package_products" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "package_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "quantity" int NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_package_products" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_package_products_package" ON "package_products" ("package_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_package_products_product" ON "package_products" ("product_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "package_products"
        ADD CONSTRAINT "FK_package_products_package"
        FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "package_products"
        ADD CONSTRAINT "FK_package_products_product"
        FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 5. Recreate product_test_campaigns table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_test_campaigns" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "product_id" uuid NOT NULL,
        "season_id" uuid,
        "name" varchar(255) NOT NULL,
        "test_budget" numeric(19,4) NOT NULL,
        "test_quantity" int NOT NULL,
        "cost_per_unit" numeric(19,4) NOT NULL,
        "sold_quantity" int NOT NULL DEFAULT 0,
        "revenue" numeric(19,4) NOT NULL DEFAULT 0,
        "profit" numeric(19,4) NOT NULL DEFAULT 0,
        "status" "test_campaign_status_enum" NOT NULL DEFAULT 'TESTING',
        "start_date" date NOT NULL,
        "end_date" date,
        "conclusions" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        CONSTRAINT "PK_product_test_campaigns" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_product_test_campaigns_product_status" ON "product_test_campaigns" ("product_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_product_test_campaigns_season" ON "product_test_campaigns" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "product_test_campaigns"
        ADD CONSTRAINT "FK_product_test_campaigns_product"
        FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "product_test_campaigns"
        ADD CONSTRAINT "FK_product_test_campaigns_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 6. Recreate coupon_seasons and coupon_packages tables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "coupon_seasons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "voucher_id" uuid NOT NULL,
        "season_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_coupon_seasons" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_seasons_voucher" ON "coupon_seasons" ("voucher_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_seasons_season" ON "coupon_seasons" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "coupon_seasons"
        ADD CONSTRAINT "FK_coupon_seasons_voucher"
        FOREIGN KEY ("voucher_id") REFERENCES "vouchers"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "coupon_seasons"
        ADD CONSTRAINT "FK_coupon_seasons_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "coupon_packages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "voucher_id" uuid NOT NULL,
        "package_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_coupon_packages" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_packages_voucher" ON "coupon_packages" ("voucher_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_packages_package" ON "coupon_packages" ("package_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "coupon_packages"
        ADD CONSTRAINT "FK_coupon_packages_voucher"
        FOREIGN KEY ("voucher_id") REFERENCES "vouchers"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "coupon_packages"
        ADD CONSTRAINT "FK_coupon_packages_package"
        FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 7. Restore columns, indexes, and foreign keys on existing tables
    await queryRunner.query(
      `ALTER TABLE "profit_records" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_profit_records_season_date" ON "profit_records" ("season_id", "recorded_at")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "profit_records"
        ADD CONSTRAINT "FK_profit_records_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "purchase_batches" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_purchase_batches_season" ON "purchase_batches" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "purchase_batches"
        ADD CONSTRAINT "FK_purchase_batches_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_price_tiers_product_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_tiers" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_tiers_product_season_role" ON "price_tiers" ("product_id", "season_id", "role_code")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "price_tiers"
        ADD CONSTRAINT "FK_price_tiers_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "price_rules" ADD COLUMN IF NOT EXISTS "applicable_season_ids" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_rules" ADD COLUMN IF NOT EXISTS "applicable_package_ids" jsonb`,
    );

    await queryRunner.query(
      `ALTER TABLE "chung_suc_campaigns" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_chung_suc_campaigns_season" ON "chung_suc_campaigns" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "chung_suc_campaigns"
        ADD CONSTRAINT "FK_chung_suc_campaigns_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_products_season" ON "products" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "products"
        ADD CONSTRAINT "FK_products_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "season_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "package_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_orders_season" ON "orders" ("season_id")`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
        ADD CONSTRAINT "FK_orders_season"
        FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
        ADD CONSTRAINT "FK_orders_package"
        FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
  }
}
