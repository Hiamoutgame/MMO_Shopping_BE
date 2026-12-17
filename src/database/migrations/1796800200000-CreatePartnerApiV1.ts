import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePartnerApiV11796800200000 implements MigrationInterface {
  name = 'CreatePartnerApiV11796800200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "partner_accesses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "account_id" uuid NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "allowed_scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "ip_whitelist" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "rate_limit_per_minute" integer NOT NULL DEFAULT 60,
        "max_active_keys" integer NOT NULL DEFAULT 3,
        "note" text NULL,
        "granted_by_account_id" uuid NULL,
        "granted_at" timestamptz NULL,
        "revoked_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PK_partner_accesses" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_partner_accesses_account_id" UNIQUE ("account_id"),
        CONSTRAINT "chk_partner_accesses_rate_limit" CHECK ("rate_limit_per_minute" > 0),
        CONSTRAINT "chk_partner_accesses_max_active_keys" CHECK ("max_active_keys" > 0)
      );
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_accesses"
        ADD CONSTRAINT "FK_partner_accesses_account"
        FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_accesses"
        ADD CONSTRAINT "FK_partner_accesses_granted_by"
        FOREIGN KEY ("granted_by_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_accesses_enabled" ON "partner_accesses" ("enabled")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "partner_api_keys" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "account_id" uuid NOT NULL,
        "name" varchar(100) NOT NULL,
        "key_prefix" varchar(32) NOT NULL,
        "key_hash" varchar(64) NOT NULL,
        "scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "is_active" boolean NOT NULL DEFAULT true,
        "last_used_at" timestamptz NULL,
        "expires_at" timestamptz NULL,
        "revoked_at" timestamptz NULL,
        "revoked_by_account_id" uuid NULL,
        "revoke_reason" varchar(255) NULL,
        "rotated_from_key_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PK_partner_api_keys" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_partner_api_keys_key_hash" UNIQUE ("key_hash")
      );
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_api_keys"
        ADD CONSTRAINT "FK_partner_api_keys_account"
        FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_api_keys"
        ADD CONSTRAINT "FK_partner_api_keys_revoked_by"
        FOREIGN KEY ("revoked_by_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_api_keys"
        ADD CONSTRAINT "FK_partner_api_keys_rotated_from"
        FOREIGN KEY ("rotated_from_key_id") REFERENCES "partner_api_keys"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_api_keys_account_id" ON "partner_api_keys" ("account_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_api_keys_active" ON "partner_api_keys" ("account_id", "is_active")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "partner_request_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "account_id" uuid NULL,
        "api_key_id" uuid NULL,
        "key_prefix" varchar(32) NULL,
        "method" varchar(10) NOT NULL,
        "path" varchar(255) NOT NULL,
        "status_code" integer NOT NULL,
        "error_code" varchar(80) NULL,
        "ip_address" varchar(45) NULL,
        "user_agent" varchar(255) NULL,
        "duration_ms" integer NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PK_partner_request_logs" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_request_logs"
        ADD CONSTRAINT "FK_partner_request_logs_account"
        FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "partner_request_logs"
        ADD CONSTRAINT "FK_partner_request_logs_api_key"
        FOREIGN KEY ("api_key_id") REFERENCES "partner_api_keys"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_request_logs_account_created" ON "partner_request_logs" ("account_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_request_logs_key_created" ON "partner_request_logs" ("api_key_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_partner_request_logs_created_at" ON "partner_request_logs" ("created_at")`,
    );

    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "partner_api_key_id" uuid NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "partner_reference" varchar(120) NULL`,
    );

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
        ADD CONSTRAINT "FK_orders_partner_api_key"
        FOREIGN KEY ("partner_api_key_id") REFERENCES "partner_api_keys"("id") ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_orders_account_partner_ref" ON "orders" ("account_id", "partner_reference") WHERE "partner_reference" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_orders_partner_api_key_paid_at" ON "orders" ("partner_api_key_id", "paid_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_orders_partner_api_key_paid_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "uq_orders_account_partner_ref"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_partner_api_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "partner_reference"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "partner_api_key_id"`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS "partner_request_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "partner_api_keys"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "partner_accesses"`);
  }
}
