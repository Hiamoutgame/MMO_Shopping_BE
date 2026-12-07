import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductReviews1796600400000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create product_reviews table
    await queryRunner.query(`
      CREATE TABLE product_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_item_id UUID NOT NULL UNIQUE,
        inventory_item_id UUID NOT NULL,
        account_id UUID NOT NULL,
        rating INT NOT NULL,
        comment TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        
        CONSTRAINT fk_product_reviews_order_item 
          FOREIGN KEY (order_item_id) 
          REFERENCES order_items(id) 
          ON DELETE CASCADE,
          
        CONSTRAINT fk_product_reviews_inventory_item 
          FOREIGN KEY (inventory_item_id) 
          REFERENCES inventory_items(id) 
          ON DELETE CASCADE,
          
        CONSTRAINT fk_product_reviews_account 
          FOREIGN KEY (account_id) 
          REFERENCES accounts(id) 
          ON DELETE CASCADE,
          
        CONSTRAINT chk_product_reviews_rating_range 
          CHECK (rating BETWEEN 1 AND 5)
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX idx_product_reviews_inventory_item 
      ON product_reviews (inventory_item_id)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_product_reviews_account 
      ON product_reviews (account_id)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_product_reviews_created_desc 
      ON product_reviews (inventory_item_id, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_product_reviews_rating 
      ON product_reviews (inventory_item_id, rating)
    `);

    // Create trigger to update updated_at
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION update_product_reviews_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      CREATE TRIGGER trigger_update_product_reviews_updated_at
      BEFORE UPDATE ON product_reviews
      FOR EACH ROW
      EXECUTE FUNCTION update_product_reviews_updated_at();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop trigger and function
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trigger_update_product_reviews_updated_at ON product_reviews`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS update_product_reviews_updated_at()`,
    );

    // Drop table (cascades will drop indexes and constraints)
    await queryRunner.query(`DROP TABLE product_reviews`);
  }
}
