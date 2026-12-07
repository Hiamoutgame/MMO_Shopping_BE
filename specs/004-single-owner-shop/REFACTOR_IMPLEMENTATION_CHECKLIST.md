# Refactor Implementation Checklist

**Created**: 2026-12-07  
**Purpose**: Detailed implementation checklist for docs refactor execution

---

## Pre-implementation

- [ ] Review all updated docs with stakeholder
- [ ] Confirm API key for tangtuongtacviet.com
  - [ ] Test API manually with Postman/curl
  - [ ] Verify services list endpoint works
  - [ ] Test add order with small quantity
  - [ ] Check balance endpoint
- [ ] Backup production database
  - [ ] Full dump: `pg_dump mmo_shopping > backup_$(date +%Y%m%d).sql`
  - [ ] Verify backup file integrity
- [ ] Setup Redis for BullQueue
  - [ ] Install Redis locally or via Docker
  - [ ] Configure connection in `.env`
  - [ ] Test connection: `redis-cli ping`

---

## Phase 1: Database Migrations

### Migration 1: Rename buff_participants table
- [ ] Create migration file: `YYYYMMDDHHMMSS-rename-buff-participants-to-buff-requests.ts`
- [ ] SQL commands:
```sql
ALTER TABLE chung_suc_participants RENAME TO buff_requests;
ALTER INDEX uq_chung_suc_participants_open_code RENAME TO uq_buff_requests_processing_target;
ALTER SEQUENCE chung_suc_participants_id_seq RENAME TO buff_requests_id_seq;
```
- [ ] Test migration up/down
- [ ] Verify TypeORM entity still works after rename

### Migration 2: Rename columns in buff_requests
- [ ] Create migration file: `YYYYMMDDHHMMSS-rename-buff-request-columns.ts`
- [ ] SQL commands:
```sql
ALTER TABLE buff_requests RENAME COLUMN code_hash TO target_account_hash;
ALTER TABLE buff_requests RENAME COLUMN encrypted_code TO encrypted_target;
ALTER TABLE buff_requests RENAME COLUMN quantity TO requested_quantity;
```
- [ ] Update unique index to reference new column names
- [ ] Test migration up/down

### Migration 3: Add new columns to buff_requests
- [ ] Create migration file: `YYYYMMDDHHMMSS-add-buff-request-tracking-columns.ts`
- [ ] SQL commands:
```sql
ALTER TABLE buff_requests
  ADD COLUMN completed_quantity INT NOT NULL DEFAULT 0 CHECK (completed_quantity >= 0),
  ADD COLUMN failed_quantity INT NOT NULL DEFAULT 0 CHECK (failed_quantity >= 0),
  ADD COLUMN external_order_id VARCHAR(100),
  ADD COLUMN tools_results JSONB,
  ADD COLUMN platform VARCHAR(50);

CREATE UNIQUE INDEX uq_buff_requests_external_order_id 
  ON buff_requests (external_order_id) 
  WHERE external_order_id IS NOT NULL;
```
- [ ] Test migration up/down
- [ ] Verify constraints work

### Migration 4: Add columns to inventory_items
- [ ] Create migration file: `YYYYMMDDHHMMSS-add-inventory-preview-metadata.ts`
- [ ] SQL commands:
```sql
ALTER TABLE inventory_items
  ADD COLUMN preview_images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN public_metadata JSONB NOT NULL DEFAULT '{}';

ALTER TABLE inventory_items
  ADD CONSTRAINT chk_preview_images_not_empty 
    CHECK (array_length(preview_images, 1) >= 1),
  ADD CONSTRAINT chk_public_metadata_required_keys
    CHECK (
      public_metadata ? 'followerCount' AND
      public_metadata ? 'videoCount' AND
      public_metadata ? 'niche' AND
      (public_metadata->>'followerCount')::int >= 0 AND
      (public_metadata->>'videoCount')::int >= 0 AND
      length(public_metadata->>'niche') > 0
    );
```
- [ ] Test migration up/down
- [ ] Test constraint violations (empty images, missing metadata keys)

### Migration 5: Create product_reviews table
- [ ] Create migration file: `YYYYMMDDHHMMSS-create-product-reviews.ts`
- [ ] SQL commands:
```sql
CREATE TABLE product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL UNIQUE,
  inventory_item_id UUID NOT NULL,
  account_id UUID NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT fk_product_reviews_order_item 
    FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_reviews_inventory_item 
    FOREIGN KEY (inventory_item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_reviews_account 
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE INDEX idx_product_reviews_inventory_item ON product_reviews (inventory_item_id);
CREATE INDEX idx_product_reviews_account ON product_reviews (account_id);
CREATE INDEX idx_product_reviews_created_desc ON product_reviews (inventory_item_id, created_at DESC);
```
- [ ] Test migration up/down
- [ ] Test foreign key constraints
- [ ] Test unique constraint on order_item_id

### Migration 6: Add platform to buff_campaigns
- [ ] Create migration file: `YYYYMMDDHHMMSS-add-buff-campaign-platform.ts`
- [ ] SQL commands:
```sql
ALTER TABLE chung_suc_campaigns
  ADD COLUMN platform VARCHAR(50),
  ADD COLUMN external_service_id INT;
```
- [ ] Test migration up/down

---

## Phase 2: Entity Refactor

### BuffRequest Entity
- [ ] Rename file: `src/modules/chung-suc/entities/chung-suc-participant.entity.ts` → `buff-request.entity.ts`
- [ ] Rename class: `ChungSucParticipant` → `BuffRequest`
- [ ] Update table name decorator: `@Entity('buff_requests')`
- [ ] Rename properties:
  - [ ] `codeHash` → `targetAccountHash`
  - [ ] `encryptedCode` → `encryptedTarget`
  - [ ] `quantity` → `requestedQuantity`
- [ ] Add new properties:
```typescript
@Column({ name: 'completed_quantity', type: 'int', default: 0 })
completedQuantity: number;

@Column({ name: 'failed_quantity', type: 'int', default: 0 })
failedQuantity: number;

@Column({ name: 'external_order_id', type: 'varchar', length: 100, nullable: true })
externalOrderId: string | null;

@Column({ name: 'tools_results', type: 'jsonb', nullable: true })
toolsResults: any | null;

@Column({ name: 'platform', type: 'varchar', length: 50, nullable: true })
platform: string | null;
```
- [ ] Update unique index decorators
- [ ] Run `npm run build` to verify no TypeScript errors

### InventoryItem Entity Enhancement
- [ ] Add new properties to `src/modules/inventory/entities/inventory-item.entity.ts`:
```typescript
@Column({ name: 'preview_images', type: 'text', array: true })
previewImages: string[];

@Column({ name: 'public_metadata', type: 'jsonb' })
publicMetadata: {
  followerCount: number;
  videoCount: number;
  niche: string;
  engagementRate?: number;
  verifiedBadge?: boolean;
  lastActiveDate?: string;
  averageViews?: number;
  averageLikes?: number;
  region?: string;
  language?: string;
};
```
- [ ] Run `npm run build` to verify

### ProductReview Entity (New)
- [ ] Create file: `src/modules/shopping/entities/product-review.entity.ts`
- [ ] Define entity:
```typescript
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { Account } from '../../identity/entities/account.entity';

@Entity('product_reviews')
export class ProductReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'order_item_id', type: 'uuid', unique: true })
  orderItemId: string;

  @ManyToOne(() => OrderItem)
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem;

  @Column({ name: 'inventory_item_id', type: 'uuid' })
  inventoryItemId: string;

  @ManyToOne(() => InventoryItem)
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItem;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```
- [ ] Add to module imports
- [ ] Run `npm run build` to verify

---

## Phase 3: DTO Refactor

### CreateBuffRequestDto
- [ ] Rename file: `src/modules/chung-suc/dto/join-campaign.dto.ts` → `create-buff-request.dto.ts`
- [ ] Rename class: `JoinCampaignDto` → `CreateBuffRequestDto`
- [ ] Update properties:
```typescript
import { IsString, IsInt, Min, IsEnum, IsOptional } from 'class-validator';

export enum Platform {
  TIKTOK = 'TIKTOK',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  YOUTUBE = 'YOUTUBE',
  TWITTER = 'TWITTER',
}

export class CreateBuffRequestDto {
  @IsString()
  targetAccount: string; // @username or URL

  @IsEnum(Platform)
  @IsOptional()
  platform?: Platform;

  @IsInt()
  @Min(1)
  quantity: number;
}
```
- [ ] Add custom validator for targetAccount format per platform
- [ ] Run `npm run build`

### BuffRequestResponseDto
- [ ] Create file: `src/modules/chung-suc/dto/buff-request-response.dto.ts`
- [ ] Define DTO:
```typescript
export class BuffRequestResponseDto {
  id: string;
  campaignId: string;
  campaignName: string;
  targetAccount: string; // masked
  platform: string | null;
  requestedQuantity: number;
  completedQuantity: number;
  failedQuantity: number;
  status: string;
  externalOrderId: string | null;
  unitPrice: string;
  totalPrice: string;
  currency: string;
  joinedAt: Date;
}
```

### CreateInventoryItemDto Enhancement
- [ ] Update `src/modules/inventory/dto/create-inventory-item.dto.ts`:
```typescript
import { IsArray, IsObject, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

class PublicMetadataDto {
  @IsInt()
  @Min(0)
  followerCount: number;

  @IsInt()
  @Min(0)
  videoCount: number;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  niche: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  engagementRate?: number;

  @IsOptional()
  @IsBoolean()
  verifiedBadge?: boolean;

  @IsOptional()
  @IsString()
  lastActiveDate?: string;
}

export class CreateInventoryItemDto {
  // ... existing fields

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  previewImages: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => PublicMetadataDto)
  publicMetadata: PublicMetadataDto;
}
```

### CreateReviewDto
- [ ] Create file: `src/modules/shopping/dto/create-review.dto.ts`:
```typescript
import { IsUUID, IsInt, Min, Max, IsString, IsOptional, MinLength } from 'class-validator';

export class CreateReviewDto {
  @IsUUID()
  orderItemId: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @IsOptional()
  @MinLength(1)
  comment?: string;
}
```

---

## Phase 4: Service Layer

### TangTuongTacApiService (New)
- [ ] Create file: `src/modules/integration/services/tang-tuong-tac-api.service.ts`
- [ ] Implement methods:
  - [ ] `getServices(): Promise<Service[]>`
  - [ ] `createOrder(params: CreateOrderParams): Promise<{ orderId: number }>`
  - [ ] `checkStatus(orderId: number): Promise<OrderStatus>`
  - [ ] `checkMultipleStatus(orderIds: number[]): Promise<Record<number, OrderStatus>>`
  - [ ] `getBalance(): Promise<{ balance: string; currency: string }>`
  - [ ] `createRefill(orderId: number): Promise<{ refillId: number }>`
- [ ] Add retry logic with exponential backoff
- [ ] Add error handling for API errors
- [ ] Add logging for all API calls
- [ ] Write unit tests with mocked axios

### BuffRequestService Refactor
- [ ] Rename methods:
  - [ ] `joinCampaign()` → `createBuffRequest()`
  - [ ] `getMyParticipations()` → `getMyBuffRequests()`
- [ ] Update validation logic:
  - [ ] Validate targetAccount format per platform
  - [ ] Check duplicate by targetAccountHash
- [ ] Update response DTOs to include new fields
- [ ] Write unit tests

### BuffWorkerService (New)
- [ ] Create file: `src/modules/chung-suc/services/buff-worker.service.ts`
- [ ] Implement `processPendingRequests()`:
```typescript
async processPendingRequests() {
  const pendingRequests = await this.buffRequestRepository.find({
    where: { status: RequestStatus.PENDING },
    take: 10,
    order: { joinedAt: 'ASC' }
  });

  for (const request of pendingRequests) {
    try {
      // Get campaign config
      const campaign = await this.campaignRepository.findOne(request.campaignId);
      
      // Build target link
      const link = this.buildTargetLink(request.encryptedTarget, campaign.platform);
      
      // Call external API
      const result = await this.tangApi.createOrder({
        serviceId: campaign.externalServiceId,
        link,
        quantity: request.requestedQuantity
      });
      
      // Update request
      await this.buffRequestRepository.update(request.id, {
        externalOrderId: result.orderId.toString(),
        status: RequestStatus.PROCESSING,
        toolsResults: { createOrder: result }
      });
      
      this.logger.log(`Created external order ${result.orderId} for request ${request.id}`);
    } catch (error) {
      this.logger.error(`Failed to process request ${request.id}:`, error);
      
      await this.buffRequestRepository.update(request.id, {
        status: RequestStatus.FAILED,
        toolsResults: { error: error.message }
      });
    }
  }
}
```
- [ ] Add BullQueue job
- [ ] Write unit tests

### BuffStatusPollerService (New)
- [ ] Create file: `src/modules/chung-suc/services/buff-status-poller.service.ts`
- [ ] Implement `pollProcessingRequests()`:
```typescript
async pollProcessingRequests() {
  const processingRequests = await this.buffRequestRepository.find({
    where: { 
      status: RequestStatus.PROCESSING,
      externalOrderId: Not(IsNull())
    },
    take: 100
  });

  if (processingRequests.length === 0) return;

  const orderIds = processingRequests.map(r => parseInt(r.externalOrderId!));
  const statusMap = await this.tangApi.checkMultipleStatus(orderIds);

  for (const request of processingRequests) {
    const orderId = parseInt(request.externalOrderId!);
    const statusData = statusMap[orderId];

    if (!statusData) continue;

    const remains = parseInt(statusData.remains);
    const completedQuantity = request.requestedQuantity - remains;
    const failedQuantity = remains > 0 && statusData.status === 'Completed' ? remains : 0;

    let newStatus: RequestStatus;
    if (statusData.status === 'Completed') {
      newStatus = failedQuantity > 0 ? RequestStatus.PARTIAL_SUCCESS : RequestStatus.COMPLETED;
    } else if (statusData.status === 'Partial') {
      newStatus = RequestStatus.PARTIAL_SUCCESS;
    } else if (statusData.status === 'Canceled') {
      newStatus = RequestStatus.FAILED;
    } else {
      newStatus = RequestStatus.PROCESSING;
    }

    await this.buffRequestRepository.update(request.id, {
      status: newStatus,
      completedQuantity,
      failedQuantity,
      toolsResults: {
        ...request.toolsResults,
        lastStatusCheck: statusData,
        lastCheckedAt: new Date().toISOString()
      }
    });
  }
}
```
- [ ] Add cron job (every 30s)
- [ ] Write unit tests

### InventoryImageService (New)
- [ ] Create file: `src/modules/inventory/services/inventory-image.service.ts`
- [ ] Implement methods:
  - [ ] `uploadImages(files: Express.Multer.File[]): Promise<string[]>`
  - [ ] `resizeAndOptimize(file: Buffer): Promise<Buffer>`
  - [ ] `uploadToS3(buffer: Buffer, key: string): Promise<string>`
  - [ ] `deleteImages(urls: string[]): Promise<void>`
- [ ] Add validation for file types (JPG, PNG, WebP)
- [ ] Add validation for file sizes (max 5MB)
- [ ] Write unit tests

### ProductReviewService (New)
- [ ] Create file: `src/modules/shopping/services/product-review.service.ts`
- [ ] Implement methods:
  - [ ] `createReview(dto: CreateReviewDto, accountId: string): Promise<ProductReview>`
  - [ ] `getProductReviews(productId: string, pagination): Promise<{ items, summary }>`
  - [ ] `calculateRatingAggregate(inventoryItemId: string): Promise<RatingAggregate>`
  - [ ] `deleteReview(reviewId: string): Promise<void>`
- [ ] Add validation:
  - [ ] Order must be COMPLETED
  - [ ] User must own the order
  - [ ] OrderItem not reviewed yet
- [ ] Invalidate rating cache after create/delete
- [ ] Write unit tests

---

## Phase 5: Controller & Routes

### ChungSucController Refactor
- [ ] Rename endpoint: `POST /campaigns/:id/join` → `POST /campaigns/:id/buff-requests`
- [ ] Update controller method name
- [ ] Update request/response DTOs
- [ ] Update Swagger decorators
- [ ] Test endpoint with Postman

### BuffRequestController (New or refactor)
- [ ] `GET /buff-requests/my` - Update response DTO
- [ ] `GET /buff-requests/:id` - Get single request with progress
- [ ] `DELETE /buff-requests/:id` - Cancel request
- [ ] Add Swagger docs
- [ ] Write e2e tests

### InventoryController Enhancement
- [ ] `POST /admin/inventory-items/:id/images` - Upload images endpoint
- [ ] Add multer middleware for file upload
- [ ] Add Swagger docs with file upload example
- [ ] Test with Postman (multipart/form-data)

### ReviewController (New)
- [ ] Create file: `src/modules/shopping/controllers/review.controller.ts`
- [ ] `POST /reviews` - Create review
- [ ] `GET /products/:id/reviews` - Get reviews with pagination
- [ ] `DELETE /admin/reviews/:id` - Delete review (admin only)
- [ ] Add Swagger docs
- [ ] Write e2e tests

---

## Phase 6: Workers & Background Jobs

### BuffWorker Queue
- [ ] Create file: `src/modules/chung-suc/queues/buff-worker.queue.ts`
- [ ] Define queue: `@InjectQueue('buff-worker')`
- [ ] Add processor:
```typescript
@Processor('buff-worker')
export class BuffWorkerProcessor {
  @Process('process-pending')
  async handleProcessPending(job: Job) {
    await this.buffWorkerService.processPendingRequests();
  }
}
```
- [ ] Add cron to enqueue jobs every minute
- [ ] Test locally with Redis

### BuffStatusPoller Cron
- [ ] Add to `src/modules/chung-suc/cron/buff-status-poller.cron.ts`
- [ ] Use `@Cron('*/30 * * * * *')` for every 30 seconds
- [ ] Add error handling and logging
- [ ] Test locally

---

## Phase 7: Tests

### Unit Tests
- [ ] `tang-tuong-tac-api.service.spec.ts` - Mock axios responses
- [ ] `buff-worker.service.spec.ts` - Mock repository and external API
- [ ] `buff-status-poller.service.spec.ts` - Mock repository and external API
- [ ] `product-review.service.spec.ts` - Mock repository and cache
- [ ] `inventory-image.service.spec.ts` - Mock S3 upload

### Integration Tests
- [ ] `POST /campaigns/:id/buff-requests` - Validation tests
- [ ] `GET /buff-requests/my` - Response format tests
- [ ] `POST /reviews` - Ownership and duplicate tests
- [ ] `GET /products/:id/reviews` - Pagination tests

### E2E Tests
- [ ] Full buff request flow: create → process → complete
- [ ] Full commerce flow: browse → buy → review
- [ ] Image upload flow: upload → display → delete

---

## Phase 8: Documentation Verification

- [ ] All docs in `specs/` reviewed and accurate
- [ ] All docs in `docs/` synced with `specs/`
- [ ] API contracts match implementation
- [ ] Architecture diagrams reflect actual code structure
- [ ] ERD matches actual database schema
- [ ] README updated with new features

---

## Phase 9: Deployment Checklist

### Environment Variables
- [ ] `TANG_TUONG_TAC_API_KEY` - API key for external service
- [ ] `REDIS_URL` - Redis connection string
- [ ] `S3_BUCKET` - S3 bucket name for images
- [ ] `S3_REGION` - S3 region
- [ ] `S3_ACCESS_KEY` - S3 access key
- [ ] `S3_SECRET_KEY` - S3 secret key
- [ ] `CDN_BASE_URL` - CDN base URL for images

### Infrastructure
- [ ] Redis server running and accessible
- [ ] S3 bucket created and permissions configured
- [ ] CDN configured for S3 bucket
- [ ] Database backup completed
- [ ] Monitoring alerts setup for BuffWorker failures
- [ ] Monitoring alerts setup for low balance on tangtuongtacviet.com

### Deployment Steps
- [ ] Run migrations on staging
- [ ] Test on staging environment
- [ ] Run migrations on production
- [ ] Deploy backend to production
- [ ] Start BuffWorker and BuffStatusPoller
- [ ] Verify workers are running (check logs)
- [ ] Test buff request creation and processing
- [ ] Test review submission
- [ ] Monitor error logs for 24 hours

---

## Post-Deployment Verification

- [ ] Create test buff request and verify it processes
- [ ] Check external API balance
- [ ] Upload test inventory item with images
- [ ] Submit test review
- [ ] Check Redis queues are working
- [ ] Check BuffWorker logs for errors
- [ ] Check BuffStatusPoller logs for errors
- [ ] Verify images are accessible via CDN
- [ ] Verify rating aggregates are calculated correctly

---

## Rollback Plan

If critical issues occur:

1. **Stop workers**: Stop BuffWorker and BuffStatusPoller
2. **Rollback migrations**: Run down migrations in reverse order
3. **Rollback code**: Deploy previous version
4. **Restore database**: From backup if data corruption occurred
5. **Restart services**: Ensure old version is running stable

---

**Estimated timeline**: 5-7 days for full implementation and testing
