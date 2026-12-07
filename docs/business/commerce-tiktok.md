# Commerce — Bán Sản Phẩm TikTok

Ngày tạo: **07/12/2026**. Phạm vi: dịch vụ **Bán sản phẩm TikTok** (TikTok Products Commerce).

**Commerce là dịch vụ bán sản phẩm digital liên quan đến TikTok (accounts, pages, groups) với delivery tự động.** Shop có inventory items (mỗi item là một tài khoản/page/group cụ thể) với preview images, metadata công khai (followerCount, videoCount, niche, engagementRate), và rating từ người mua trước. Khách browse, chọn item, thanh toán qua ví, và nhận credentials ngay sau khi thanh toán thành công.

Chủ shop vận hành bằng ADMIN; khách dùng tài khoản MMO với quyền USER. Commerce và Buff tương tác là hai nghiệp vụ riêng biệt.

---

## 1. Cách Đọc Tài Liệu

- **User Story:** nhu cầu của một người sử dụng, viết theo mẫu "Là …, tôi muốn …, để …".
- **Business Rule:** điều kiện nghiệp vụ bắt buộc hoặc giới hạn của một thao tác.
- **Tiêu chí chấp nhận:** tình huống quan sát được để xác định tính năng có đáp ứng nhu cầu hay không.
- **Có code:** đã đối chiếu source; không đồng nghĩa đã kiểm thử trên DB hoặc production.
- **Dự kiến / cần chốt:** hướng xử lý chưa được triển khai hoặc chưa đủ căn cứ để coi là quyết định nghiệp vụ cuối cùng.

---

## 2. Đối Tượng và Thuật Ngữ

| Đối tượng | Hiểu đơn giản | Đối chiếu Code |
| --- | --- | --- |
| **Khách / USER** | Người đăng nhập MMO, browse và mua sản phẩm TikTok | `CatalogController`, `ShoppingController`, `CommerceController` |
| **Chủ shop / ADMIN** | Người tạo product, upload inventory items với preview images và metadata | `CatalogController.admin*`, `InventoryController.admin*` |
| **Product — Sản phẩm** | Loại sản phẩm bán (ví dụ: "Tài khoản TikTok 10K follower", "TikTok Page verified") | `Product` entity |
| **ProductVariant — Biến thể** | SKU cụ thể của product (ví dụ: "10K-15K follower", "15K-20K follower") | `ProductVariant` entity |
| **InventoryItem — Item kho** | MỘT đơn vị hàng có thể bán (một tài khoản TikTok cụ thể, với username và password riêng) | `InventoryItem` entity |
| **Preview Images** | Ảnh showcase của inventory item (screenshot profile, stats, sample videos) | `InventoryItem.previewImages` array |
| **Public Metadata** | Thông tin công khai của item: followerCount, videoCount, niche, engagementRate, verifiedBadge, lastActiveDate | `InventoryItem.publicMetadata` jsonb |
| **Encrypted Payload** | Credentials để login (username/password, email/password, token, etc.) — được mã hóa | `InventoryItem.encryptedPayload` text |
| **ProductReview — Đánh giá** | Review của khách sau khi mua, gồm rating (1-5 sao) và comment | `ProductReview` entity |
| **Rating Aggregate** | Tổng hợp rating: average score và số lượng reviews | Computed field trên `InventoryItem` |
| **Order — Đơn hàng** | Đơn mua của khách, gồm nhiều OrderItems | `Order` entity |
| **OrderItem** | Một item trong đơn hàng, link tới InventoryItem đã mua | `OrderItem` entity |

Nguồn controller/service: `CatalogController`, `ShoppingController`, `CommerceController`, `InventoryService`, `ProductReviewService`.

---

## 3. Luồng Nghiệp Vụ

### 3.1. Luồng Cơ Bản

```mermaid
flowchart LR
    A[Admin upload InventoryItem với preview + metadata] --> B[Khách browse Products]
    B --> C[Khách xem detail: preview images + metadata + rating]
    C --> D[Khách add to cart và checkout]
    D --> E[Deduct wallet balance]
    E --> F[Mark InventoryItem SOLD]
    F --> G[Khách nhận credentials qua Order detail]
    G --> H[Khách submit review với rating 1-5]
    H --> I[Update rating aggregate cho InventoryItem]
```

### 3.2. Chi Tiết Từng Bước

#### 3.2.1. Admin quản lý Inventory

1. **Admin tạo Product**: Chọn category, tên product, mô tả, images (product-level)
2. **Admin tạo ProductVariant**: Chọn product, tên variant (ví dụ: "10K-15K follower"), giá, fulfillment type
3. **Admin tạo InventoryItem**:
   - Chọn product variant
   - Upload **preview images** (ít nhất 1 ảnh): screenshot profile, stats page, sample videos
   - Nhập **public metadata**:
     - `followerCount` (required): Số follower (int >= 0)
     - `videoCount` (required): Số video đã đăng (int >= 0)
     - `niche` (required): Chủ đề chính (string, ví dụ: "Beauty", "Gaming", "Food")
     - `engagementRate` (optional): Tỷ lệ tương tác (decimal, ví dụ: 0.05 = 5%)
     - `verifiedBadge` (optional): Có dấu tích xanh không (boolean)
     - `lastActiveDate` (optional): Ngày post cuối cùng (date)
   - Nhập **encrypted payload** (credentials):
     - Format linh hoạt: có thể là `{username, password}`, `{email, password}`, `{token}`, hoặc bất kỳ format nào
     - Backend mã hóa trước khi lưu DB
   - Item mới có status `AVAILABLE`

#### 3.2.2. Khách browse và mua

1. **Browse products**:
   - Xem danh sách products với filters (category, price range, niche)
   - Thấy images, giá, số items available

2. **Xem detail product**:
   - API endpoint: `GET /v1/products/:id/inventory-items`
   - Response: danh sách inventory items **AVAILABLE** của product đó
   - Mỗi item hiển thị:
     - Preview images (carousel hoặc grid)
     - Public metadata: followerCount, videoCount, niche, engagementRate, verifiedBadge
     - Rating aggregate: average score (ví dụ: 4.5/5) và số reviews (ví dụ: 23 reviews)
   - **KHÔNG** hiển thị encrypted payload (credentials)

3. **Add to cart và checkout**:
   - Khách chọn item → Add to cart
   - Checkout → Deduct wallet balance
   - Nếu balance không đủ → Reject, yêu cầu nạp tiền
   - Nếu OK:
     - Tạo Order với status `COMPLETED`
     - Tạo OrderItem link tới InventoryItem
     - Mark InventoryItem status: `AVAILABLE` → `SOLD`

4. **Nhận credentials**:
   - Khách vào Order detail: `GET /v1/orders/:id`
   - API decrypt payload và trả credentials cho items thuộc order đó
   - Chỉ user sở hữu order mới được xem credentials

5. **Submit review** (optional):
   - API endpoint: `POST /v1/reviews`
   - Body: `{ orderItemId, rating: 1-5, comment?: string }`
   - Validation:
     - Order phải đã `COMPLETED`
     - User phải là chủ order
     - OrderItem chưa được review (UNIQUE constraint)
   - Backend tạo ProductReview, cập nhật rating aggregate của InventoryItem

---

## 4. User Stories

### 4.1. User Stories — Khách Hàng

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-COM-01** | Là khách, tôi muốn browse danh sách products TikTok để chọn loại phù hợp | Danh sách products với filters (category, price, niche), hiển thị images, giá, số items available | ✅ Có (endpoint `GET /products`) |
| **US-COM-02** | Là khách, tôi muốn xem chi tiết các inventory items của một product để chọn item cụ thể | Endpoint `GET /products/:id/inventory-items` trả list items AVAILABLE với preview images, public metadata (followerCount, videoCount, niche, engagementRate), và rating aggregate | 🔧 Cần implement endpoint mới |
| **US-COM-03** | Là khách, tôi muốn xem preview images của item dưới dạng carousel/grid | FE render preview images từ array `previewImages`, hỗ trợ zoom và swipe | 🔧 Cần FE implement |
| **US-COM-04** | Là khách, tôi muốn thấy rating trung bình và số lượng reviews của item trước khi mua | API trả `rating: { average: 4.5, count: 23 }` cho mỗi item | 🔧 Cần compute rating aggregate |
| **US-COM-05** | Là khách, tôi muốn add item vào cart và checkout | Endpoint `POST /cart/items` và `POST /checkout` | ✅ Có |
| **US-COM-06** | Là khách, tôi muốn nhận credentials ngay sau khi thanh toán thành công | Endpoint `GET /orders/:id` trả decrypted payload cho items thuộc order của user | ✅ Có (cần verify security) |
| **US-COM-07** | Là khách, tôi muốn submit review với rating 1-5 sao và comment sau khi mua | Endpoint `POST /reviews` với validation: order COMPLETED, user owns order, chưa review | 🔧 Cần implement endpoint mới |
| **US-COM-08** | Là khách, tôi muốn xem danh sách reviews của một product | Endpoint `GET /products/:id/reviews` trả list reviews với rating, comment, reviewer name (masked), created date | 🔧 Cần implement endpoint mới |

### 4.2. User Stories — Admin

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-COM-ADM-01** | Là admin, tôi muốn tạo Product và ProductVariant | Endpoints `POST /admin/products` và `POST /admin/products/:id/variants` | ✅ Có |
| **US-COM-ADM-02** | Là admin, tôi muốn upload InventoryItem với preview images và public metadata | Endpoint `POST /admin/inventory-items` với body: `{ productVariantId, payload, previewImages: string[], publicMetadata: { followerCount, videoCount, niche, engagementRate?, verifiedBadge?, lastActiveDate? } }` | 🔧 Cần enhance endpoint với validation |
| **US-COM-ADM-03** | Là admin, tôi muốn upload ảnh cho inventory item | Endpoint `POST /admin/inventory-items/:id/images` (multipart/form-data), backend resize và upload lên storage, append URL vào `previewImages` array | ⬜ Chưa có |
| **US-COM-ADM-04** | Là admin, tôi muốn xem danh sách inventory items với filters (product, variant, status) | Endpoint `GET /admin/inventory-items?productId=&variantId=&status=AVAILABLE` | ✅ Có |
| **US-COM-ADM-05** | Là admin, tôi muốn cập nhật public metadata của item (khi thông tin thay đổi) | Endpoint `PATCH /admin/inventory-items/:id` với body: `{ publicMetadata }` | 🔧 Cần enhance endpoint |
| **US-COM-ADM-06** | Là admin, tôi muốn xóa hoặc moderate reviews spam | Endpoint `DELETE /admin/reviews/:id` | ⬜ Chưa có (optional feature) |

### 4.3. User Stories Cho Giai Đoạn Hoàn Thiện

| Mã | User Story | Điều Cần Xác Định |
| --- | --- | --- |
| **US-COM-NEXT-01** | Là admin, tôi muốn bulk upload inventory items từ CSV/Excel | Import format, validation rules |
| **US-COM-NEXT-02** | Là khách, tôi muốn favorite một item để mua sau | Favorite InventoryItem (hiện tại chỉ favorite Product) |
| **US-COM-NEXT-03** | Là khách, tôi muốn so sánh nhiều items side-by-side | Compare UI với metadata và rating |
| **US-COM-NEXT-04** | Là admin, tôi muốn set auto-price dựa trên followerCount/engagementRate | Dynamic pricing engine |

---

## 5. Business Rules

| Mã | Quy Tắc Nghiệp Vụ | Bằng Chứng |
| --- | --- | --- |
| **BR-COM-01** | Shop chỉ bán sản phẩm TikTok (accounts, pages, groups), không bán sản phẩm của platform khác | Product category và naming convention |
| **BR-COM-02** | Một inventory item thuộc một product variant duy nhất | `InventoryItem.productVariantId` FK |
| **BR-COM-03** | Preview images là required, ít nhất 1 ảnh | CHECK constraint `array_length(preview_images, 1) >= 1` |
| **BR-COM-04** | Public metadata phải có 3 fields bắt buộc: `followerCount`, `videoCount`, `niche` | Validation trong DTO và migration CHECK constraint |
| **BR-COM-05** | `followerCount` và `videoCount` phải >= 0 | Validation `@Min(0)` |
| **BR-COM-06** | `niche` không được rỗng | Validation `@IsNotEmpty()` |
| **BR-COM-07** | Encrypted payload format linh hoạt: có thể là `{username, password}`, `{email, password}`, `{token}`, etc. | Không enforce schema cho payload, chỉ validate là non-empty JSON |
| **BR-COM-08** | Chỉ user sở hữu order mới được xem credentials (decrypted payload) | Guard check `order.accountId === req.user.accountId` |
| **BR-COM-09** | ProductReview chỉ được tạo cho order đã COMPLETED | Validation trong service |
| **BR-COM-10** | Mỗi OrderItem chỉ được review một lần | UNIQUE constraint `order_item_id` trong bảng `product_reviews` |
| **BR-COM-11** | Rating phải từ 1 đến 5 | CHECK constraint `rating BETWEEN 1 AND 5` |
| **BR-COM-12** | Comment là optional, nếu có thì không rỗng sau trim | Validation `@IsOptional() @MinLength(1)` |
| **BR-COM-13** | Rating aggregate được tính lại mỗi khi có review mới | Trigger hoặc application-level aggregate update |
| **BR-COM-14** | InventoryItem status transitions: `AVAILABLE` → `RESERVED` (khi add to cart) → `SOLD` (khi checkout) → `VOID` (khi refund) | State machine trong service |
| **BR-COM-15** | Khách chỉ browse được items với status `AVAILABLE` | Filter trong query `GET /products/:id/inventory-items` |
| **BR-COM-16** | Admin có thể xem tất cả items (kể cả SOLD, VOID) | Admin endpoint `GET /admin/inventory-items` không filter status |

---

## 6. InventoryItem Status Transitions

| Từ | Tới | Trigger | Có thể rollback? |
| --- | --- | --- | --- |
| `AVAILABLE` | `RESERVED` | Add to cart | ✅ (nếu cart timeout hoặc user cancel) |
| `RESERVED` | `AVAILABLE` | Cart timeout hoặc user cancel cart | ✅ |
| `RESERVED` | `SOLD` | Checkout thành công | ❌ |
| `SOLD` | `VOID` | Refund (admin hoặc warranty claim approved) | ✅ (item có thể re-sell sau khi verify) |
| `VOID` | `AVAILABLE` | Admin verify và re-activate item | ✅ |

---

## 7. Preview Images Guidelines

### 7.1. Requirements

- **Minimum**: 1 ảnh
- **Recommended**: 3-5 ảnh (profile screenshot, stats page, sample videos, engagement examples)
- **Format**: JPG, PNG, WebP
- **Max size**: 5MB per image (trước khi resize)
- **Dimensions**: Auto resize về max 1200x1200px, maintain aspect ratio

### 7.2. Best Practices

1. **Profile Screenshot**: Full profile page với avatar, bio, follower count, video count
2. **Stats Page**: Screenshot của analytics (nếu có): views, likes, comments trends
3. **Sample Videos**: Top 3-5 videos với engagement numbers
4. **Engagement Examples**: Screenshot comments section để show engagement quality

### 7.3. Storage

- **Option A**: AWS S3 / Cloudflare R2 (cần confirm)
- **Option B**: Local MinIO (self-hosted S3-compatible)
- **Option C**: Static folder `/public/uploads/inventory-images/` (simple but not scalable)

**URL format**: `https://cdn.example.com/inventory-images/{itemId}/{filename}.webp`

---

## 8. Public Metadata Schema

```typescript
interface PublicMetadata {
  // Required fields
  followerCount: number;        // >= 0
  videoCount: number;           // >= 0
  niche: string;                // Non-empty, examples: "Beauty", "Gaming", "Food", "Tech", "Travel"
  
  // Optional fields
  engagementRate?: number;      // 0.0 - 1.0, example: 0.05 = 5%
  verifiedBadge?: boolean;      // Có dấu tích xanh không
  lastActiveDate?: string;      // ISO 8601 date, example: "2026-12-01"
  
  // Future extensions (not enforced yet)
  averageViews?: number;        // Trung bình views per video
  averageLikes?: number;        // Trung bình likes per video
  region?: string;              // "Vietnam", "US", "Global"
  language?: string;            // "vi", "en", "zh"
}
```

### 8.1. Validation Rules

| Field | Rule | Example |
| --- | --- | --- |
| `followerCount` | `int >= 0` | `12500` |
| `videoCount` | `int >= 0` | `85` |
| `niche` | `string, non-empty, max 100 chars` | `"Beauty & Makeup"` |
| `engagementRate` | `decimal 0.0 - 1.0` | `0.045` (4.5%) |
| `verifiedBadge` | `boolean` | `true` |
| `lastActiveDate` | `ISO 8601 date, <= today` | `"2026-12-05"` |

---

## 9. Encrypted Payload Format

Payload là **flexible structure** vì mỗi loại sản phẩm TikTok có thể cần thông tin khác nhau.

### 9.1. Examples

**TikTok Account (username + password)**:
```json
{
  "type": "tiktok_account_credentials",
  "username": "user123",
  "password": "SecureP@ss123",
  "email": "user123@example.com",
  "emailPassword": "EmailP@ss456",
  "notes": "Change password after login"
}
```

**TikTok Account (email login)**:
```json
{
  "type": "tiktok_account_email",
  "email": "account@gmail.com",
  "password": "P@ssw0rd",
  "phoneNumber": "+84912345678",
  "recoveryEmail": "recovery@gmail.com"
}
```

**TikTok Account (token-based)**:
```json
{
  "type": "tiktok_account_token",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "dGVzdF9yZWZyZXNoX3Rva2VuXzEyMzQ1...",
  "expiresAt": "2027-01-01T00:00:00Z",
  "instructions": "Import token to app settings"
}
```

**TikTok Business Page**:
```json
{
  "type": "tiktok_business_page",
  "pageId": "1234567890",
  "adminEmail": "admin@business.com",
  "adminPassword": "AdminP@ss",
  "businessCenter": "https://business.tiktok.com/page/1234567890",
  "notes": "Full admin access"
}
```

### 9.2. Encryption

- **Algorithm**: AES-256-GCM
- **Key management**: Lưu trong environment variable `PAYLOAD_ENCRYPTION_KEY`
- **IV**: Random 16 bytes, lưu cùng với encrypted data
- **Format lưu DB**: `{iv}:{encryptedData}:{authTag}` (base64 encoded)

---

## 10. Rating System

### 10.1. Rating Aggregate Calculation

```typescript
interface RatingAggregate {
  average: number;        // 0.0 - 5.0, 1 decimal place (ví dụ: 4.5)
  count: number;          // Tổng số reviews
  distribution?: {        // Optional: phân bố rating
    5: number;            // Số reviews 5 sao
    4: number;            // Số reviews 4 sao
    3: number;            // Số reviews 3 sao
    2: number;            // Số reviews 2 sao
    1: number;            // Số reviews 1 sao
  };
}
```

**Calculation**:
```sql
SELECT 
  ROUND(AVG(rating)::numeric, 1) as average,
  COUNT(*) as count
FROM product_reviews
WHERE inventory_item_id = :itemId;
```

### 10.2. Display Guidelines

- **Stars**: Full stars, half stars, empty stars (ví dụ: ★★★★☆ = 4.5)
- **Text**: "4.5/5 (23 reviews)"
- **Distribution chart** (optional): Bar chart showing count per star level

### 10.3. Review Moderation (Optional)

- Admin có thể delete review spam
- Flagging system: users có thể báo cáo review inappropriate
- Auto-hide review nếu nhiều flags (threshold: 5 flags)

---

## 11. API Endpoints Summary

### 11.1. Public Endpoints (User)

| Method | Endpoint | Mô tả | Hiện trạng |
| --- | --- | --- | --- |
| `GET` | `/v1/products` | List products với filters | ✅ Có |
| `GET` | `/v1/products/:id` | Product detail | ✅ Có |
| `GET` | `/v1/products/:id/inventory-items` | List available inventory items với preview + metadata + rating | 🔧 Cần implement |
| `GET` | `/v1/products/:id/reviews` | List reviews của product | 🔧 Cần implement |
| `POST` | `/v1/cart/items` | Add item to cart | ✅ Có |
| `POST` | `/v1/checkout` | Checkout và nhận credentials | ✅ Có |
| `GET` | `/v1/orders/:id` | Order detail với decrypted credentials | ✅ Có |
| `POST` | `/v1/reviews` | Submit review | 🔧 Cần implement |

### 11.2. Admin Endpoints

| Method | Endpoint | Mô tả | Hiện trạng |
| --- | --- | --- | --- |
| `POST` | `/v1/admin/products` | Tạo product | ✅ Có |
| `POST` | `/v1/admin/products/:id/variants` | Tạo variant | ✅ Có |
| `GET` | `/v1/admin/inventory-items` | List inventory items (all statuses) | ✅ Có |
| `POST` | `/v1/admin/inventory-items` | Tạo inventory item với preview + metadata | 🔧 Cần enhance |
| `POST` | `/v1/admin/inventory-items/:id/images` | Upload ảnh cho item | ⬜ Chưa có |
| `PATCH` | `/v1/admin/inventory-items/:id` | Update metadata hoặc status | 🔧 Cần enhance |
| `DELETE` | `/v1/admin/reviews/:id` | Delete review (moderation) | ⬜ Chưa có |

---

## 12. Các Vấn Đề Cần Giải Quyết

### 12.1. Database Schema (Đã xác định)

| Item | Hiện tại | Cần thêm | Priority |
| --- | --- | --- | --- |
| `InventoryItem.previewImages` | ❌ | `text[]` NOT NULL, CHECK `array_length >= 1` | P0 |
| `InventoryItem.publicMetadata` | ❌ | `jsonb` NOT NULL, CHECK required keys | P0 |
| Table `product_reviews` | ❌ | CREATE TABLE | P0 |
| Rating aggregate | ❌ | Computed field hoặc materialized view | P0 |

### 12.2. Features Chưa Có (Cần implement)

| Feature | Mô tả | Priority |
| --- | --- | --- |
| InventoryItem list endpoint | `GET /products/:id/inventory-items` với preview + metadata + rating | P0 |
| Image upload endpoint | `POST /admin/inventory-items/:id/images` với resize và upload lên storage | P0 |
| ProductReview module | Entity, Service, Controller cho reviews | P0 |
| Rating aggregate calculator | Service để compute và cache rating aggregate | P0 |
| Storage service | Wrapper cho S3/R2/MinIO/static folder | P1 |
| Image CDN | URL rewriting và caching | P2 |
| Review moderation | Admin delete review, flag system | P3 |

### 12.3. Quyết Định Cần Chốt

1. **Storage solution**: AWS S3, Cloudflare R2, local MinIO, hay static folder?
2. **CDN**: Có dùng CDN không? URL structure?
3. **Image processing**: Resize on upload hay lazy (on-the-fly)?
4. **Rating cache**: Computed field, materialized view, hay Redis cache?
5. **Review moderation**: Admin có thể delete review không? Flag threshold?
6. **Pagination**: Default page size cho inventory items list (20, 50, 100)?

---

## 13. Tài Liệu Tham Khảo

- [Database Entities](../../specs/000-foundation/contracts/entities.md) — InventoryItem, ProductReview specs
- [API Contracts](../../specs/004-single-owner-shop/contracts/api/) — Commerce endpoints
- [Architecture Diagrams](../../specs/004-single-owner-shop/architecture.md) — Commerce with Reviews flow
- [Implementation Checklist](../../specs/004-single-owner-shop/REFACTOR_IMPLEMENTATION_CHECKLIST.md) — Tasks chi tiết

---

**Lịch sử cập nhật**:
- **07/12/2026**: Tạo mới document cho Commerce TikTok business rules
