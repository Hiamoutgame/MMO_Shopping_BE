> Nguồn: `docs/database/entities.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Thiết Kế Database Entities Cho MMO Shopping

> Stack: PostgreSQL + TypeORM code-first trên NestJS.
> Domain: shop hàng số, ví nội bộ, voucher, mã tiếp sức gọi tools bên ngoài, ticket hỗ trợ và bảo hành.

> **Phạm vi đích — 23/10/2026:** Shop có một chủ thể bán hàng; `ADMIN` là chủ shop, `USER` là khách. Product/variant/inventory thuộc shop, không thêm `sellerId` hoặc bảng shop để chia kho. Đây là thiết kế dữ liệu cốt lõi, chưa liệt kê toàn bộ entity mở rộng trong source. Seller cũ và chênh lệch giữa migration với entity `Order` phải kiểm kê trước khi dọn; không được suy ra DB đang chạy chỉ có các bảng trong tài liệu này. Xem [nghiệp vụ](../../004-single-owner-shop/contracts/business/single-owner-shop.md), [plan chuyển dữ liệu](../../004-single-owner-shop/history/plan-single-owner-shop.md), [rule](rule-business.md).

## 1. Kết Luận Thiết Kế

Thiết kế không còn giới hạn ở 17 entity ban đầu. Sau khi so với `userStory.md`, V1 cần thêm auth session, voucher redemption, mã tiếp sức, endpoint tools, ticket, bảo hành, outbox và audit.

Voucher và mã tiếp sức là hai nghiệp vụ khác nhau:

- `Voucher`: mã giảm giá khi checkout.
- `SupportCodeRequest`: code user nhập để Shop gửi sang tools bên ngoài sau khi thanh toán.

Rating/review chưa thuộc V1, nên filter theo rating chuyển sang V2.

## 2. Quy Ước Chung

| Quy ước         | Chuẩn                                                                      |
| :-------------- | :------------------------------------------------------------------------- |
| Primary key     | `uuid`, `gen_random_uuid()`/`@PrimaryGeneratedColumn('uuid')`              |
| Timestamp       | `timestamptz`                                                              |
| Money           | `numeric(19,4)` trong DB, `string` trong TS entity                         |
| Currency        | `char(3)`, mặc định `VND`                                                  |
| Table/column    | `snake_case`, table số nhiều                                               |
| Entity/property | `PascalCase` class, `camelCase` property                                   |
| Soft delete     | Master/config entity dùng `deletedAt`; transaction/audit không soft delete |
| Secrets         | payload hàng số và credentials tools phải lưu dạng mã hóa                  |

## 3. Enum

| Enum                       | Giá trị                                                                     |
| :------------------------- | :-------------------------------------------------------------------------- |
| `AccountStatus`            | `ACTIVE`, `INACTIVE`, `SUSPENDED`                                           |
| `ProductStatus`            | `DRAFT`, `ACTIVE`, `INACTIVE`, `ARCHIVED`                                   |
| `VariantStatus`            | `ACTIVE`, `INACTIVE`                                                        |
| `FulfillmentType`          | `AUTO`, `MANUAL`, `EXTERNAL`                                                |
| `InventoryStatus`          | `AVAILABLE`, `RESERVED`, `SOLD`, `VOID`                                     |
| `OrderType`                | `STANDARD`, `SUPPORT_CODE`                                                  |
| `OrderStatus`              | `PENDING`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED` |
| `PaymentStatus`            | `PENDING`, `PAID`, `FAILED`, `REFUNDED`                                     |
| `DiscountType`             | `PERCENTAGE`, `FIXED_AMOUNT`                                                |
| `PaymentProvider`          | `VNPAY`, `MOMO`, `ZALOPAY`, `BANK_TRANSFER`                                 |
| `PaymentType`              | `DEPOSIT`, `REFUND`                                                         |
| `PaymentTransactionStatus` | `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`                               |
| `WalletTransactionType`    | `CREDIT`, `DEBIT`                                                           |
| `WalletTransactionStatus`  | `PENDING`, `COMPLETED`, `FAILED`, `REVERSED`                                |
| `IntegrationAuthType`      | `NONE`, `API_KEY`, `BEARER_TOKEN`, `HMAC`                                   |
| `SupportCodeRequestStatus` | `ACTIVE`, `PROCESSING`, `SUCCESS`, `PARTIAL_SUCCESS`, `FAILED`, `CANCELLED` |
| `SupportDispatchStatus`    | `PENDING`, `SENT`, `SUCCEEDED`, `FAILED`, `CANCELLED`                       |
| `SupportTicketStatus`      | `OPEN`, `PENDING_ADMIN`, `PENDING_USER`, `RESOLVED`, `CLOSED`               |
| `SupportMessageSenderType` | `USER`, `ADMIN`, `SYSTEM`                                                   |
| `WarrantyClaimStatus`      | `REQUESTED`, `APPROVED`, `REJECTED`, `FULFILLED`, `CANCELLED`               |
| `OutboxEventStatus`        | `PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`, `DEAD`                      |

## 4. Entity Theo Module

| Module        | Entity                | Mục đích                                                      |
| :------------ | :-------------------- | :------------------------------------------------------------ |
| `identity`    | `Role`                | Role `ADMIN`, `USER`.                                         |
| `identity`    | `Account`             | Tài khoản người dùng/admin.                                   |
| `identity`    | `AuthSession`         | Refresh session, logout, logout-all, reuse detection.         |
| `catalog`     | `Category`            | Cây danh mục.                                                 |
| `catalog`     | `Product`             | Sản phẩm bán.                                                 |
| `catalog`     | `ProductCategory`     | N-N product/category, có tối đa một primary category/product. |
| `catalog`     | `ProductVariant`      | SKU bán, giá, fulfillment, thời hạn và bảo hành.              |
| `inventory`   | `InventoryItem`       | Một đơn vị hàng số có thể giao, payload mã hóa.               |
| `shopping`    | `Cart`                | Một cart/account.                                             |
| `shopping`    | `CartItem`            | Item trong cart, trỏ variant.                                 |
| `shopping`    | `Favorite`            | Product user yêu thích.                                       |
| `shopping`    | `ProductView`         | Lượt xem theo account hoặc session ẩn danh.                   |
| `commerce`    | `Voucher`             | Mã giảm giá.                                                  |
| `commerce`    | `VoucherRedemption`   | Lịch sử dùng voucher, source of truth cho usage limit.        |
| `commerce`    | `Order`               | Đơn hàng chuẩn hoặc đơn mã tiếp sức.                          |
| `commerce`    | `OrderItem`           | Snapshot product/variant/price/warranty khi mua.              |
| `finance`     | `Wallet`              | Ví VND của account.                                           |
| `finance`     | `PaymentTransaction`  | Giao dịch cổng nạp tiền/hoàn tiền.                            |
| `finance`     | `WalletTransaction`   | Ledger thay đổi số dư ví.                                     |
| `integration` | `IntegrationEndpoint` | Endpoint tools bên ngoài, credentials mã hóa.                 |
| `cashback`    | `CashbackConnection`  | Liên kết 1-1 account MMO với token Hoàn Phí 247 đã mã hóa.     |
| `automation`  | `SupportCodeRequest`  | Request mã tiếp sức của user.                                 |
| `automation`  | `SupportDispatch`     | Một lần gửi request sang một tool endpoint.                   |
| `support`     | `SupportTicket`       | Thread hỗ trợ user-admin.                                     |
| `support`     | `SupportMessage`      | Tin nhắn trong ticket.                                        |
| `support`     | `WarrantyClaim`       | Yêu cầu bảo hành/đổi hàng số.                                 |
| `shopping`    | `ProductReview`       | Review của user về InventoryItem đã mua.                      |
| `system`      | `OutboxEvent`         | Hàng đợi side effect sau commit DB.                           |
| `system`      | `SystemSetting`       | Cấu hình hệ thống không nhạy cảm.                             |
| `system`      | `AdminAuditLog`       | Audit hành động admin.                                        |
| `system`      | `IdempotencyRecord`   | Shared idempotency scope/key record cho checkout, refund và callback. |

## 5. Ràng Buộc Quan Trọng

| Bảng                    | Ràng buộc                                                                                                         |
| :---------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `accounts`              | `email` unique, `role_id` FK.                                                                                     |
| `auth_sessions`         | `refresh_token_hash` unique, index `account_id`, `expires_at`.                                                    |
| `product_categories`    | PK `(product_id, category_id)`, partial unique `product_id where is_primary = true`.                              |
| `product_variants`      | `sku` unique, `price >= 0`.                                                                                       |
| `carts`                 | `account_id` unique.                                                                                              |
| `cart_items`            | unique `(cart_id, product_variant_id)`, `quantity > 0`.                                                           |
| `favorites`             | unique `(account_id, product_id)`.                                                                                |
| `vouchers`              | `code` unique, money không âm, `ends_at > starts_at`, percent discount `<= 100` enforce ở service/migration. |
| `voucher_redemptions`   | unique `order_id`, index `(voucher_id, account_id)` để enforce per-account limit bằng transaction.                |
| `orders`                | `order_number` unique, optional `idempotency_key` unique, `refunded_amount >= 0`, `discount_amount <= subtotal`, `total_amount = subtotal - discount_amount`. |
| `order_items`           | `quantity > 0`, `total_amount = unit_price * quantity`, snapshot `warranty_expires_at`.                           |
| `wallets`               | `account_id` unique, `balance >= 0`.                                                                              |
| `payment_transactions`  | `idempotency_key` unique, `merchant_reference` unique, unique `(provider, provider_transaction_id)`, `amount > 0`. |
| `wallet_transactions`   | `idempotency_key` unique, `purpose`, partial unique nullable `payment_transaction_id`, `balance_after >= 0`.      |
| `idempotency_records`   | unique `(scope, key)`, lưu request hash và response đã xử lý để replay an toàn.                                  |
| `inventory_items`       | `preview_images` NOT NULL, CHECK `array_length(preview_images, 1) >= 1`; `public_metadata` NOT NULL, validate required keys (followerCount, videoCount, niche). |
| `product_reviews`       | UNIQUE `order_item_id`, CHECK `rating BETWEEN 1 AND 5`, FK `order_item_id` → `order_items`, FK `inventory_item_id` → `inventory_items`. |
| `support_code_requests` | `quantity > 0`, partial unique nullable `order_id`, stores `result_flags boolean[]`.                              |
| `support_dispatches`    | unique `(request_id, endpoint_id)`, partial unique nullable `external_request_id`.                                |
| `integration_endpoints` | `code` unique, `timeout_ms > 0`, `priority >= 0`.                                                                 |
| `cashback_connections`  | `account_id` unique/FK, token và challenge mã hóa, xóa cascade theo account.                                      |
| `outbox_events`         | partial unique nullable `idempotency_key`, `attempts >= 0`.                                                       |
| `buff_requests`         | Rename từ `chung_suc_participants`. Partial unique `(campaign_id, target_account_hash)` where status IN ('PENDING','CHECKING','PROCESSING'). `requested_quantity > 0`, `completed_quantity >= 0`, `failed_quantity >= 0`. Partial unique nullable `external_order_id`. |

## 5a. Buff Tương Tác Entities (Updated 2026-12-07)

### BuffCampaign

**Table**: `chung_suc_campaigns`  
**Purpose**: Campaign buff tương tác cho social media accounts

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | uuid | PK | Campaign ID |
| `season_id` | uuid | FK nullable | Reference to Season (optional) |
| `product_id` | uuid | FK NOT NULL | Reference to Product |
| `name` | varchar(255) | NOT NULL | Campaign display name |
| `slug` | varchar(255) | UNIQUE NOT NULL | URL-friendly slug |
| `description` | text | nullable | Campaign description |
| `image_url` | varchar(500) | nullable | Campaign banner image |
| `buff_type` | enum | NOT NULL | VIEW, LIKE, FOLLOW, COMMENT, SHARE |
| `platform` | varchar(50) | nullable | Nền tảng của gói |
| `external_service_id` | int | nullable | Mã dịch vụ Tăng Tương Tác Việt |
| `external_service_type` | varchar(30) | nullable | Loại đã xác minh là Default hoặc Custom Comments |
| `external_min_quantity` | int | nullable | Số lượt tối thiểu từ dịch vụ |
| `external_max_quantity` | int | nullable | Số lượt tối đa từ dịch vụ |
| `max_quantity_per_order` | int | NOT NULL | Giới hạn số lượng buff **PER REQUEST** (không phải tổng campaign) |
| `start_time` | timestamptz | NOT NULL | Campaign start time |
| `end_time` | timestamptz | NOT NULL | Campaign end time, CHECK `end_time > start_time` |
| `status` | enum | NOT NULL, default DRAFT | DRAFT, UPCOMING, ACTIVE, PAUSED, ENDED, COMPLETED, CLOSED |
| `completion_conditions` | jsonb | nullable | Điều kiện hoàn thành (future use) |
| `rewards` | jsonb | nullable | Rewards config (future use) |
| `created_at` | timestamptz | NOT NULL | Creation timestamp |
| `updated_at` | timestamptz | NOT NULL | Last update timestamp |
| `deleted_at` | timestamptz | nullable | Soft delete timestamp |

**Indexes**:
- PK: `id`
- Unique: `slug`
- Index: `(status, start_time, end_time)` cho query active campaigns
- Index: `product_id`
- Index: `season_id`

**Notes**:
- `max_quantity_per_order` là limit cho MỖI request, không phải tổng campaign
- `external_service_id` link với service ID từ tangtuongtacviet.com API
- Gói đặt tự động cần cấu hình nền tảng và dịch vụ đã xác minh.

### BuffRequest

**Table**: `buff_requests` (rename từ `chung_suc_participants`)  
**Purpose**: User request để buff tương tác cho social media account

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | uuid | PK | Request ID |
| `campaign_id` | uuid | FK NOT NULL | Reference to BuffCampaign |
| `account_id` | uuid | FK NOT NULL | User account |
| `order_id` | uuid | FK nullable | Reference to Order (future: payment integration) |
| `target_account_hash` | varchar(64) | NOT NULL | SHA256 hash of target account (for duplicate check) |
| `encrypted_target` | text | NOT NULL | Encrypted target account (username/URL) |
| `platform` | varchar(50) | nullable | TIKTOK, FACEBOOK, INSTAGRAM, YOUTUBE, TWITTER |
| `requested_quantity` | int | NOT NULL, CHECK > 0 | Số lượt buff yêu cầu |
| `completed_quantity` | int | NOT NULL, default 0, CHECK >= 0 | Số lượt đã hoàn thành |
| `failed_quantity` | int | NOT NULL, default 0, CHECK >= 0 | Số lượt thất bại |
| `external_order_id` | varchar(100) | nullable | Mã đơn từ Tăng Tương Tác Việt |
| `external_submission` | jsonb | nullable | Mã dịch vụ và loại đã lưu lúc đặt, gồm bình luận đã mã hóa nếu có |
| `status` | enum | NOT NULL, default PENDING | PENDING, CHECKING, PROCESSING, COMPLETED, PARTIAL_SUCCESS, FAILED, CANCELLED |
| `unit_price` | numeric(19,4) | NOT NULL, CHECK >= 0 | Giá snapshot lúc tạo request |
| `currency` | char(3) | NOT NULL, default 'VND' | Currency |
| `joined_at` | timestamptz | NOT NULL, default now() | Thời điểm tạo request |
| `cancelled_at` | timestamptz | nullable | Thời điểm cancel |
| `tools_results` | jsonb | nullable | Raw response từ tangtuongtacviet.com API |
| `metadata` | jsonb | nullable | Additional metadata (status history, notes, etc.) |

**Indexes**:
- PK: `id`
- Index: `(campaign_id, account_id)`
- Index: `(campaign_id, joined_at)`
- Index: `status`
- Partial Unique: `(campaign_id, target_account_hash)` WHERE `status IN ('PENDING','CHECKING','PROCESSING')` — Ngăn trùng target đang xử lý
- Partial Unique: `external_order_id` WHERE `external_order_id IS NOT NULL` — External order ID phải unique

**Migration notes**:
- Rename table: `chung_suc_participants` → `buff_requests`
- Rename columns:
  - `code_hash` → `target_account_hash`
  - `encrypted_code` → `encrypted_target`
  - `quantity` → `requested_quantity`
- Add columns: `completed_quantity`, `failed_quantity`, `external_order_id`, `tools_results`, `platform`
- Update unique index name

**Notes**:
- `target_account_hash` dùng để check duplicate request cho cùng target trong cùng campaign
- `encrypted_target` lưu username/@username/URL đã encrypted
- `external_order_id` được fill khi BuffWorker gọi tangtuongtacviet.com API
- `tools_results` lưu full response từ API calls để audit và debug
- `completed_quantity + failed_quantity <= requested_quantity`

### RequestStatus Enum

```typescript
enum RequestStatus {
  PENDING = 'PENDING',                 // Chờ BuffWorker xử lý
  CHECKING = 'CHECKING',               // Admin đang verify target account
  PROCESSING = 'PROCESSING',           // Đang buff (có external_order_id)
  COMPLETED = 'COMPLETED',             // Hoàn thành 100%
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS', // Hoàn thành một phần
  FAILED = 'FAILED',                   // Thất bại hoàn toàn
  CANCELLED = 'CANCELLED'              // User hoặc admin cancel
}
```

**Status transitions**:
- PENDING → CHECKING (admin manual check)
- PENDING → PROCESSING (BuffWorker tạo external order)
- PENDING → CANCELLED (user cancel)
- CHECKING → PROCESSING (admin approve)
- CHECKING → FAILED (admin reject)
- PROCESSING → COMPLETED (100% success từ API)
- PROCESSING → PARTIAL_SUCCESS (một phần success)
- PROCESSING → FAILED (API failed hoặc timeout)

## 5b. Commerce Enhancement Entities (New 2026-12-07)

### InventoryItem Enhancements

**Existing columns** remain unchanged. **Add new columns**:

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `preview_images` | text[] | NOT NULL, CHECK `array_length(preview_images, 1) >= 1` | Array of image URLs (screenshots, stats) |
| `public_metadata` | jsonb | NOT NULL | Public info: followerCount, videoCount, niche, engagementRate, etc. |

**public_metadata schema**:
```typescript
interface PublicMetadata {
  // Required
  followerCount: number;     // >= 0
  videoCount: number;        // >= 0
  niche: string;             // Non-empty, max 100 chars
  
  // Optional
  engagementRate?: number;   // 0.0 - 1.0 (ví dụ: 0.05 = 5%)
  verifiedBadge?: boolean;   // Có dấu tích xanh không
  lastActiveDate?: string;   // ISO 8601 date
  averageViews?: number;     // Trung bình views per video
  averageLikes?: number;     // Trung bình likes per video
  region?: string;           // "Vietnam", "US", "Global"
  language?: string;         // "vi", "en", "zh"
}
```

**Validation**:
- `preview_images` must have at least 1 image
- `public_metadata` must contain required keys: `followerCount`, `videoCount`, `niche`
- `followerCount >= 0`, `videoCount >= 0`
- `niche` must be non-empty string
- If `engagementRate` present, must be between 0.0 and 1.0

**Migration**:
```sql
ALTER TABLE inventory_items 
  ADD COLUMN preview_images text[] NOT NULL DEFAULT '{}',
  ADD COLUMN public_metadata jsonb NOT NULL DEFAULT '{}',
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

### ProductReview (New Table)

**Table**: `product_reviews`  
**Purpose**: User reviews cho inventory items đã mua

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | uuid | PK | Review ID |
| `order_item_id` | uuid | FK UNIQUE NOT NULL | Reference to OrderItem (one review per order item) |
| `inventory_item_id` | uuid | FK NOT NULL | Reference to InventoryItem |
| `account_id` | uuid | FK NOT NULL | Reviewer account |
| `rating` | int | NOT NULL, CHECK `rating BETWEEN 1 AND 5` | Star rating (1-5) |
| `comment` | text | nullable | Review comment (optional) |
| `created_at` | timestamptz | NOT NULL, default now() | Review submission time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last update time |

**Indexes**:
- PK: `id`
- Unique: `order_item_id` — Mỗi OrderItem chỉ được review một lần
- Index: `inventory_item_id` — Để aggregate rating
- Index: `account_id` — Để query reviews của user
- Index: `(inventory_item_id, created_at DESC)` — Để query recent reviews

**Foreign Keys**:
- `order_item_id` → `order_items(id)` ON DELETE CASCADE
- `inventory_item_id` → `inventory_items(id)` ON DELETE CASCADE
- `account_id` → `accounts(id)` ON DELETE CASCADE

**Business rules**:
- Review chỉ được tạo khi Order đã COMPLETED
- User phải là chủ order (validation trong service layer)
- Rating từ 1-5, comment optional nhưng nếu có thì không rỗng sau trim
- Một OrderItem chỉ được review một lần (UNIQUE constraint)

**Rating aggregate calculation**:
```sql
SELECT 
  inventory_item_id,
  ROUND(AVG(rating)::numeric, 1) as average_rating,
  COUNT(*) as review_count,
  COUNT(CASE WHEN rating = 5 THEN 1 END) as five_star,
  COUNT(CASE WHEN rating = 4 THEN 1 END) as four_star,
  COUNT(CASE WHEN rating = 3 THEN 1 END) as three_star,
  COUNT(CASE WHEN rating = 2 THEN 1 END) as two_star,
  COUNT(CASE WHEN rating = 1 THEN 1 END) as one_star
FROM product_reviews
WHERE inventory_item_id = :itemId
GROUP BY inventory_item_id;
```

**Cache strategy**:
- Option A: Computed column trong InventoryItem (requires trigger)
- Option B: Materialized view (refresh on review insert/update)
- Option C: Redis cache (invalidate on review changes)
- **Recommended**: Option C (most flexible, no DB trigger needed)

## 6. Luồng Nghiệp Vụ

### 6.1 Checkout Sản Phẩm Số

1. Lock wallet và inventory khả dụng trong DB transaction.
2. Snapshot giá vào `OrderItem`.
3. Áp voucher hợp lệ, ghi `VoucherRedemption`.
4. Ghi `WalletTransaction` debit với idempotency key.
5. Chuyển inventory sang `RESERVED`/`SOLD`, gắn `orderItemId`.
6. Nếu có external side effect, ghi `OutboxEvent`, worker xử lý sau commit.

### 6.3 Khách mua và review tài khoản TikTok

1. Khách gọi `GET /v1/products/:id/inventory-items` để xem grid.
2. Chọn account, add to cart (lưu `cart_item.inventory_item_id`).
3. Checkout → tạo Order, debit wallet, reserve inventory.
4. Order COMPLETED → khách xem payload (credentials) trong order detail.
5. Sau 24-72h, khách gọi `POST /v1/reviews` với `orderItemId`, `rating`, `comment`.
6. Backend validate ownership, insert `ProductReview`, invalidate rating cache.

### 6.2 Nạp Ví

1. Tạo `PaymentTransaction` trạng thái `PENDING`.
2. Callback cổng thanh toán kiểm tra chữ ký và idempotency.
3. Nếu thành công, cập nhật `PaymentTransaction.SUCCEEDED`, cộng ví và ghi một `WalletTransaction.CREDIT`.
4. Callback lặp không được cộng ví lần hai.

### 6.3 Mã Tiếp Sức

> Từ 2026-10-09, nghiệp vụ tiếp sức chạy trên module `chung-suc` (`chung_suc_campaigns`, `chung_suc_participants`); xem mục chung-suc trong `docs/api/README`. Luồng bên dưới và các bảng `support_code_requests`, `support_dispatches` là thiết kế cũ, chưa có service nào dùng.

1. User nhập `code` + `quantity`.
2. Nếu code/request chưa tồn tại theo phạm vi user/order thì tạo `SupportCodeRequest.ACTIVE`.
3. User thanh toán bằng ví qua `Order.orderType = SUPPORT_CODE`.
4. Sau khi payment thành công, request chuyển `PROCESSING` và ghi `OutboxEvent`.
5. Worker fan-out sang nhiều `IntegrationEndpoint` active, tạo `SupportDispatch`.
6. Tool callback trả success/failure từng endpoint; backend verify HMAC/timestamp/idempotency.
7. Backend cập nhật `resultFlags` theo thứ tự dispatch.
8. Tất cả true = `SUCCESS`; tất cả false = `FAILED`; lẫn true/false = `PARTIAL_SUCCESS`.

“Không tồn tại” không phải enum status; đó là kết quả truy vấn không có `SupportCodeRequest`.

### 6.4 Ticket Và Bảo Hành

- Ticket V1 dùng REST polling qua `SupportTicket` và `SupportMessage`.
- Bảo hành kiểm tra `OrderItem.warrantyExpiresAt`.
- Claim duyệt thành công gán `replacementInventoryItemId` và ghi audit.

## 7. ERD Rút Gọn

```mermaid
erDiagram
    Role ||--o{ Account : has
    Account ||--o{ AuthSession : owns
    Account ||--|| Cart : owns
    Account ||--|| Wallet : owns
    Account ||--o{ Order : places
    Account ||--o{ Favorite : saves
    Account ||--o{ ProductView : views
    Product ||--o{ ProductVariant : has
    Product ||--o{ ProductCategory : categorized
    Category ||--o{ ProductCategory : contains
    ProductVariant ||--o{ InventoryItem : stocked
    ProductVariant ||--o{ CartItem : selected
    Cart ||--o{ CartItem : contains
    Voucher ||--o{ VoucherRedemption : redeemed
    Order ||--o{ OrderItem : contains
    Order ||--o{ VoucherRedemption : uses
    Wallet ||--o{ PaymentTransaction : funds
    Wallet ||--o{ WalletTransaction : ledger
    PaymentTransaction ||--o| WalletTransaction : credits
    Order ||--o{ WalletTransaction : debits
    Order ||--o| SupportCodeRequest : pays
    SupportCodeRequest ||--o{ SupportDispatch : dispatches
    IntegrationEndpoint ||--o{ SupportDispatch : receives
    SupportTicket ||--o{ SupportMessage : contains
    OrderItem ||--o{ WarrantyClaim : claims
    InventoryItem ||--o{ WarrantyClaim : original_or_replacement
    OutboxEvent }o--|| SupportCodeRequest : publishes
```

## 8. Tiêu Chí Chấp Nhận

- Docs và entity code thống nhất về module, enum, quan hệ và constraint chính.
- `npm run build` backend chạy thành công.
- Migration sinh ra các bảng mới và partial unique index đúng.
- Voucher usage được kiểm soát qua `VoucherRedemption`.
- Mã tiếp sức trả được `boolean[]` nhưng vẫn có `SupportDispatch` để audit/retry.
- Wallet và inventory không âm/không bán trùng trong test concurrency.
- Secret không xuất hiện trong log/response mặc định.

## 9. Dự Kiến Theo Spec 005 (Planned)

> Nguồn: [spec 005](../../005-admin-panel/spec.md) mục Key Entities (05/12/2026). Mọi mục dưới đây là **planned**, chưa có migration hay entity code. Khi triển khai phải qua migration mới (BIZ-22). Role vẫn chỉ `USER`/`ADMIN`.

### 9.1 Entity mới

| Module | Entity | Mục đích | Story |
| :-- | :-- | :-- | :-- |
| `system` | `UserActivityLog` | Nhật ký hoạt động khách: `accountId`, `action`, `ipAddress`, `userAgent`, `refType`, `refId`; chỉ ghi thêm. | US3 |
| `finance` | `ManualDepositRequest` | Yêu cầu nạp thủ công: `accountId`, `amount`, `note`, `proofUrl`, `status`, `reviewedBy`, `reviewReason`, `ledgerId`. | US6 |
| `finance` (`SystemSetting` nhóm `payment`) | Không có bảng riêng | Bật/tắt, `minAmount`, `maxAmount`, hướng dẫn cho `SEPAY` và `MANUAL`, lưu trong `SystemSetting`. | US6 |
| `finance` | `DepositPromotionTier` | Mốc nạp `minAmount` và `bonusPercent`, `active`. | US8 |
| `system` | `BlockedIp` | IP, `reason`, `attempts`, hạn chặn, `source` `MANUAL`/`AUTO`. | US7 |
| `system` | `JobStatus` | Tên job nền, lần chạy cuối, kết quả, lỗi đã che. | US10 |
| `blog` | `BlogPost`, `BlogCategory` | Bài viết và chuyên mục, `slug` duy nhất, `status` `DRAFT`/`PUBLISHED`. | US11 |
| `affiliate` | `AffiliateLink`, `AffiliateClick`, `AffiliateCommission`, `AffiliateWithdrawal` | Chương trình giới thiệu riêng của shop; `AffiliateCommission` là sổ hoa hồng (trước, đổi, sau, lý do). Không dùng chung bảng với `CashbackConnection`. | US12 |
| `email-campaign` | `EmailCampaign`, `EmailQueueItem` | Chiến dịch và hàng đợi thư; trạng thái `DRAFT`, `RUNNING`, `COMPLETED`, `FAILED`. | US13 |
| `system` | `Currency`, `Language` | Cấu hình hiển thị; ví, ledger, checkout luôn `VND`. | US14 |

### 9.2 Trường và giá trị mới trên entity hiện có

| Entity | Thay đổi (planned) |
| :-- | :-- |
| `ProductVariant` | `costPrice numeric(19,4) >= 0`, mặc định `0` (nơi lưu chốt ở Open Questions 1 của spec 005). |
| `OrderItem` | `unitCost`: snapshot giá vốn lúc mua; sửa `costPrice` sau không đổi đơn cũ. |
| `Product` | `minPurchaseQty >= 1`, `maxPurchaseQty >= minPurchaseQty`, `sellOrder` `OLDEST_FIRST` (mặc định) hoặc `NEWEST_FIRST`. |
| `WalletTransaction` | Loại/purpose mới: `ADMIN_ADJUSTMENT` (kèm `reason`, `adminId`), `MANUAL_DEPOSIT`, `DEPOSIT_BONUS`, tuỳ chọn `AFFILIATE_PAYOUT`. |
| `SystemSetting` | Thêm nhóm `general`, `maintenance`, `purchase`, `tax`, `notice`, `content`, `smtp`, `telegram`, `security`, `affiliate`, `branding`, `payment`; secret mã hoá, chỉ ghi. |
| `AdminAuditLog` | Ghi thêm các thao tác ghi mới của admin, diff đã che secret. |

### 9.3 Ràng buộc dự kiến

| Bảng | Ràng buộc |
| :-- | :-- |
| `manual_deposit_requests` | Một yêu cầu chỉ chuyển trạng thái một lần; duyệt idempotent theo `Idempotency-Key` và theo id yêu cầu. |
| `deposit_promotion_tiers` | `min_amount > 0`, `bonus_percent` trong `(0, 100]`, `min_amount` unique. |
| `blocked_ips` | `ip` unique đang hiệu lực, định dạng IP hợp lệ. |
| `blog_posts` | `slug` unique; xoá chuyên mục còn bài bị từ chối. |
| `currencies` | `code` unique, `rate_to_vnd > 0`, tối đa một `is_default`. |
| `user_activity_logs` | Index `(account_id, created_at)`; không có API sửa/xoá. |
| `affiliate_commissions` | Idempotent theo giao dịch nạp gốc; hoa hồng khả dụng không âm. |
