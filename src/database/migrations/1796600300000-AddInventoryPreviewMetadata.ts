import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInventoryPreviewMetadata1796600300000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add new columns with defaults for existing rows
    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD COLUMN preview_images TEXT[] NOT NULL DEFAULT '{}',
        ADD COLUMN public_metadata JSONB NOT NULL DEFAULT '{}'
    `);

    // Add constraint: at least 1 preview image required
    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD CONSTRAINT chk_inventory_items_preview_images_not_empty 
          CHECK (array_length(preview_images, 1) >= 1)
    `);

    // Add constraint: required metadata keys
    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD CONSTRAINT chk_inventory_items_public_metadata_required_keys
          CHECK (
            public_metadata ? 'followerCount' AND
            public_metadata ? 'videoCount' AND
            public_metadata ? 'niche' AND
            (public_metadata->>'followerCount')::int >= 0 AND
            (public_metadata->>'videoCount')::int >= 0 AND
            length(public_metadata->>'niche') > 0
          )
    `);

    // Add index for metadata queries
    await queryRunner.query(`
      CREATE INDEX idx_inventory_items_public_metadata_follower_count 
      ON inventory_items ((public_metadata->>'followerCount'))
    `);

    await queryRunner.query(`
      CREATE INDEX idx_inventory_items_public_metadata_niche 
      ON inventory_items ((public_metadata->>'niche'))
    `);

    // Note: Existing rows will violate constraints. 
    // Manual data migration needed before enabling these constraints.
    // For now, we'll set constraints as NOT VALID and validate later.
    await queryRunner.query(`
      ALTER TABLE inventory_items
        DROP CONSTRAINT chk_inventory_items_preview_images_not_empty
    `);

    await queryRunner.query(`
      ALTER TABLE inventory_items
        DROP CONSTRAINT chk_inventory_items_public_metadata_required_keys
    `);

    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD CONSTRAINT chk_inventory_items_preview_images_not_empty 
          CHECK (array_length(preview_images, 1) >= 1) NOT VALID
    `);

    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD CONSTRAINT chk_inventory_items_public_metadata_required_keys
          CHECK (
            public_metadata ? 'followerCount' AND
            public_metadata ? 'videoCount' AND
            public_metadata ? 'niche' AND
            (public_metadata->>'followerCount')::int >= 0 AND
            (public_metadata->>'videoCount')::int >= 0 AND
            length(public_metadata->>'niche') > 0
          ) NOT VALID
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(
      `DROP INDEX idx_inventory_items_public_metadata_niche`,
    );
    await queryRunner.query(
      `DROP INDEX idx_inventory_items_public_metadata_follower_count`,
    );

    // Drop constraints
    await queryRunner.query(
      `ALTER TABLE inventory_items DROP CONSTRAINT chk_inventory_items_public_metadata_required_keys`,
    );
    await queryRunner.query(
      `ALTER TABLE inventory_items DROP CONSTRAINT chk_inventory_items_preview_images_not_empty`,
    );

    // Drop columns
    await queryRunner.query(`
      ALTER TABLE inventory_items
        DROP COLUMN public_metadata,
        DROP COLUMN preview_images
    `);
  }
}
