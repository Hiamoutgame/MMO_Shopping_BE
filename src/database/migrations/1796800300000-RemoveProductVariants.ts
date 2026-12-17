import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bỏ ProductVariant (spec 008). Giá chuyển xuống inventory_items, bảo hành
 * chuyển lên products, giỏ theo tài khoản cụ thể, dòng đơn tham chiếu Kho.
 *
 * Lưu ý down: tạo lại cấu trúc cũ với MỘT biến thể mặc định cho mỗi Kho; làm
 * mất giá riêng từng tài khoản (lấy giá thấp nhất của Kho) và tên biến thể gốc.
 * Giỏ để trống. Chỉ dùng để quay lui code cũ trên staging.
 */
export class RemoveProductVariants1796800300000 implements MigrationInterface {
  name = 'RemoveProductVariants1796800300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Tiền điều kiện: không có dòng trỏ vào biến thể không tồn tại.
    const orphans = (await queryRunner.query(`
      SELECT (
        (SELECT COUNT(*) FROM "inventory_items" i
          LEFT JOIN "product_variants" v ON v."id" = i."product_variant_id"
          WHERE v."id" IS NULL)
        +
        (SELECT COUNT(*) FROM "order_items" o
          LEFT JOIN "product_variants" v ON v."id" = o."product_variant_id"
          WHERE v."id" IS NULL)
      )::text AS n
    `)) as Array<{ n: string }>;
    if (Number(orphans[0]?.n ?? 0) > 0) {
      throw new Error(
        `Không thể bỏ biến thể: ${orphans[0].n} dòng inventory_items/order_items trỏ vào biến thể không tồn tại`,
      );
    }

    // 2. Thêm cột nullable.
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "warranty_duration_days" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ADD COLUMN "product_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ADD COLUMN "price" numeric(19, 4)`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN "product_id" uuid`,
    );

    // 3. Backfill (kể cả biến thể đã soft-delete).
    await queryRunner.query(`
      UPDATE "products" p
      SET "warranty_duration_days" = w."max_days"
      FROM (
        SELECT "product_id", MAX("warranty_duration_days") AS "max_days"
        FROM "product_variants"
        GROUP BY "product_id"
      ) w
      WHERE w."product_id" = p."id"
    `);
    await queryRunner.query(`
      UPDATE "inventory_items" i
      SET "product_id" = v."product_id", "price" = v."price"
      FROM "product_variants" v
      WHERE v."id" = i."product_variant_id"
    `);
    await queryRunner.query(`
      UPDATE "order_items" o
      SET "product_id" = v."product_id"
      FROM "product_variants" v
      WHERE v."id" = o."product_variant_id"
    `);

    // 4. NOT NULL, CHECK, FK, index.
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ALTER COLUMN "product_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ALTER COLUMN "price" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "product_id" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD CONSTRAINT "chk_products_warranty_duration_days"
      CHECK ("warranty_duration_days" IS NULL OR "warranty_duration_days" >= 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "inventory_items"
      ADD CONSTRAINT "chk_inventory_items_price" CHECK ("price" >= 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "inventory_items"
      ADD CONSTRAINT "FK_inventory_items_product_id"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "order_items"
      ADD CONSTRAINT "FK_order_items_product_id"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_inventory_items_product_status"
      ON "inventory_items" ("product_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_inventory_items_status_price"
      ON "inventory_items" ("status", "price")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_order_items_product_id" ON "order_items" ("product_id")
    `);

    // 5. Giỏ: xóa dòng cũ, đổi sang inventory_item_id.
    await queryRunner.query(`DELETE FROM "cart_items"`);
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "uq_cart_items_cart_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "chk_cart_items_quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "FK_de29bab7b2bb3b49c07253275f1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP COLUMN "product_variant_id"`,
    );
    await queryRunner.query(`ALTER TABLE "cart_items" DROP COLUMN "quantity"`);
    await queryRunner.query(
      `ALTER TABLE "cart_items" ADD COLUMN "inventory_item_id" uuid NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "cart_items"
      ADD CONSTRAINT "FK_cart_items_inventory_item_id"
      FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "cart_items"
      ADD CONSTRAINT "uq_cart_items_cart_inventory_item"
      UNIQUE ("cart_id", "inventory_item_id")
    `);

    // 6. Snapshot biến thể trên dòng đơn thành nullable.
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "variant_name" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "sku" DROP NOT NULL`,
    );

    // 7. Xóa cột/FK/index biến thể, bảng và enum.
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_inventory_items_variant_status"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_inventory_items_product_variant_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "FK_7b49d2c28e5e4bb916532b480fa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP COLUMN "product_variant_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "FK_11836543386b9135a47d54cab70"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN "product_variant_id"`,
    );
    await queryRunner.query(`DROP TABLE "product_variants"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."product_variants_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."product_variants_fulfillment_type_enum"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Tạo lại enum + bảng product_variants.
    await queryRunner.query(`
      CREATE TYPE "public"."product_variants_fulfillment_type_enum" AS ENUM('AUTO', 'MANUAL', 'EXTERNAL')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."product_variants_status_enum" AS ENUM('ACTIVE', 'INACTIVE')
    `);
    await queryRunner.query(`
      CREATE TABLE "product_variants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "product_id" uuid NOT NULL,
        "sku" character varying(100) NOT NULL,
        "name" character varying(255) NOT NULL,
        "price" numeric(19, 4) NOT NULL,
        "fulfillment_type" "public"."product_variants_fulfillment_type_enum" NOT NULL,
        "status" "public"."product_variants_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "attributes" jsonb,
        "duration_days" integer,
        "warranty_duration_days" integer,
        CONSTRAINT "UQ_46f236f21640f9da218a063a866" UNIQUE ("sku"),
        CONSTRAINT "chk_product_variants_price" CHECK (price >= 0),
        CONSTRAINT "PK_281e3f2c55652d6a22c0aa59fd7" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_product_variants_product_id" ON "product_variants" ("product_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "product_variants"
      ADD CONSTRAINT "FK_6343513e20e2deab45edfce1316"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);

    // Một biến thể mặc định cho mỗi Kho có tài khoản hoặc dòng đơn.
    await queryRunner.query(`
      INSERT INTO "product_variants"
        ("product_id", "sku", "name", "price", "fulfillment_type", "status", "warranty_duration_days")
      SELECT
        p."id",
        'LEGACY-' || p."id"::text,
        'Mặc định',
        COALESCE((SELECT MIN(i."price") FROM "inventory_items" i WHERE i."product_id" = p."id"), 0),
        'AUTO',
        'ACTIVE',
        p."warranty_duration_days"
      FROM "products" p
      WHERE EXISTS (SELECT 1 FROM "inventory_items" i WHERE i."product_id" = p."id")
         OR EXISTS (SELECT 1 FROM "order_items" o WHERE o."product_id" = p."id")
    `);

    // inventory_items
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ADD COLUMN "product_variant_id" uuid`,
    );
    await queryRunner.query(`
      UPDATE "inventory_items" i
      SET "product_variant_id" = v."id"
      FROM "product_variants" v
      WHERE v."product_id" = i."product_id"
    `);
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ALTER COLUMN "product_variant_id" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "inventory_items"
      ADD CONSTRAINT "FK_7b49d2c28e5e4bb916532b480fa"
      FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_inventory_items_product_variant_id"
      ON "inventory_items" ("product_variant_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_inventory_items_variant_status"
      ON "inventory_items" ("product_variant_id", "status")
    `);

    // order_items: điền snapshot cho đơn mới (NULL) trước khi đặt NOT NULL.
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN "product_variant_id" uuid`,
    );
    await queryRunner.query(`
      UPDATE "order_items" o
      SET "product_variant_id" = v."id"
      FROM "product_variants" v
      WHERE v."product_id" = o."product_id"
    `);
    await queryRunner.query(`
      UPDATE "order_items"
      SET "variant_name" = COALESCE("variant_name", 'Mặc định'),
          "sku" = COALESCE("sku", 'LEGACY-' || "product_id"::text)
      WHERE "variant_name" IS NULL OR "sku" IS NULL
    `);
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "product_variant_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "variant_name" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "sku" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "order_items"
      ADD CONSTRAINT "FK_11836543386b9135a47d54cab70"
      FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);

    // cart_items: để trống.
    await queryRunner.query(`DELETE FROM "cart_items"`);
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "uq_cart_items_cart_inventory_item"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "FK_cart_items_inventory_item_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP COLUMN "inventory_item_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" ADD COLUMN "product_variant_id" uuid NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" ADD COLUMN "quantity" integer NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "cart_items"
      ADD CONSTRAINT "chk_cart_items_quantity" CHECK (quantity > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "cart_items"
      ADD CONSTRAINT "uq_cart_items_cart_variant" UNIQUE ("cart_id", "product_variant_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "cart_items"
      ADD CONSTRAINT "FK_de29bab7b2bb3b49c07253275f1"
      FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id")
      ON DELETE NO ACTION ON UPDATE NO ACTION
    `);

    // Gỡ cột mới.
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_order_items_product_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_inventory_items_status_price"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."idx_inventory_items_product_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "FK_order_items_product_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN "product_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "FK_inventory_items_product_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP CONSTRAINT IF EXISTS "chk_inventory_items_price"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP COLUMN "price"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP COLUMN "product_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "chk_products_warranty_duration_days"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "warranty_duration_days"`,
    );
  }
}
