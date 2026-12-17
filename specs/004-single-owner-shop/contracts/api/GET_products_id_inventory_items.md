# GET /v1/products/:productId/inventory-items

> **Đã thay bởi [`GET /api/v1/listings`](../../../008-remove-product-variant/contracts/GET_listings.md) (spec 008, 17/12/2026).** Endpoint này chưa từng được triển khai và sẽ không được triển khai. Lưới công khai dùng `GET /listings?productId=` (xem thêm [`GET /listings/:inventoryItemId`](../../../008-remove-product-variant/contracts/GET_listings_id.md)). Nội dung bên dưới chỉ còn là lịch sử thiết kế; query `variantId` và `productVariantId` không còn tồn tại.

Danh sách các inventory items (tài khoản TikTok) khả dụng của một Product, 
hiển thị dưới dạng grid/marketplace.

**Auth**: Public (không cần đăng nhập)

**Mục đích**: Cho phép khách xem từng tài khoản cụ thể với ảnh, thông tin kênh 
và rating trước khi quyết định mua (REQ-02).

## Request

**Method**: `GET`

**Path**: `/api/v1/products/:productId/inventory-items`

**Path params**:
- `productId`: UUID - ID của Product

**Query params**:
- `page`: integer (default 1, min 1)
- `pageSize`: integer (default 20, min 1, max 100)
- `variantId`: UUID (optional) - filter theo ProductVariant cụ thể

**Headers**: Không yêu cầu auth header

**Example**:
```
GET /api/v1/products/550e8400-e29b-41d4-a716-446655440000/inventory-items?page=1&pageSize=20
```

## Validation

- `productId` phải là UUID hợp lệ
- Product phải tồn tại và có status = ACTIVE
- `page` và `pageSize` trong range cho phép
- `variantId` (nếu có) phải thuộc Product này

## Response

### 200 OK

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "productVariantId": "uuid",
        "previewImages": [
          "https://cdn.example.com/inventory/uuid/profile.jpg",
          "https://cdn.example.com/inventory/uuid/stats.jpg",
          "https://cdn.example.com/inventory/uuid/video-sample.jpg"
        ],
        "publicMetadata": {
          "followerCount": 15000,
          "followingCount": 120,
          "videoCount": 45,
          "avgViews": 5000,
          "engagementRate": 8.5,
          "niche": "Beauty & Fashion",
          "accountAge": "6 months"
        },
        "rating": {
          "average": 4.5,
          "count": 12
        },
        "createdAt": "2026-10-15T10:30:00Z"
      }
    ],
    "total": 150,
    "page": 1,
    "pageSize": 20,
    "totalPages": 8
  },
  "message": null,
  "errorCode": null
}
```

**Field descriptions**:
- `previewImages`: array URL ảnh preview (screenshot profile, stats, samples)
- `publicMetadata`: object chứa thông tin kênh công khai
  - `followerCount`, `followingCount`, `videoCount`: integer >= 0
  - `avgViews`: average views per video
  - `engagementRate`: percentage (0-100)
  - `niche`: category/niche của kênh
  - `accountAge`: string mô tả tuổi account (vd: "3 months", "1 year")
- `rating`: object aggregate (null nếu chưa có review)
  - `average`: float (1 decimal place)
  - `count`: integer số lượng review

### 404 NOT_FOUND

Product không tồn tại hoặc không active.

### 400 BAD_REQUEST

Query params không hợp lệ.

## Ràng buộc nghiệp vụ

**BIZ-TIKTOK-01**: Chỉ trả InventoryItem có `status = AVAILABLE` (không trả RESERVED/SOLD/VOID).

**BIZ-TIKTOK-02**: Không trả `encryptedPayload` (credentials) hay `metadata` nội bộ; 
chỉ trả `publicMetadata` và `previewImages`.

**BIZ-TIKTOK-03**: Rating aggregate query từ bảng `product_reviews` JOIN theo 
`inventory_item_id`; nếu không có review thì field `rating` là null.

**BIZ-TIKTOK-04**: Pagination bắt buộc; không có option "trả tất cả" để tránh query quá lớn.

**BIZ-TIKTOK-05**: Nếu `variantId` truyền vào không thuộc `productId` thì trả 400.

## Idempotency

API này chỉ đọc nên idempotent tự nhiên; không yêu cầu `Idempotency-Key`.

## Transaction & concurrency

Query đọc từ replica (nếu có); không cần transaction hay lock.

## Dữ liệu nhạy cảm

**BIZ-09 reference**: `encryptedPayload` không được trả trong response này; 
chỉ được trả khi khách xem order detail của đơn COMPLETED thuộc họ.

## Audit

Không yêu cầu audit log cho API public read-only này.
