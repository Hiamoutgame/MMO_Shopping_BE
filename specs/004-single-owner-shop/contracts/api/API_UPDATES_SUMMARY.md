# API Contracts Updates Summary

**Updated**: 2026-12-07  
**Purpose**: Summary of API changes for Buff Tương Tác and Commerce enhancements

---

## 1. Buff tương tác

| Hành động | API |
| --- | --- |
| Danh sách gói đã cấu hình và đang mở | `GET /api/v1/campaigns/active` |
| Tạo một yêu cầu cho gói đã chọn | `POST /api/v1/buff-tuong-tac/campaigns/:campaignId/requests` |
| Admin xem toàn bộ gói | `GET /api/v1/admin/campaigns` |
| Admin xem dịch vụ nhà cung cấp đặt được | `GET /api/v1/admin/campaigns/provider-services` |
| Admin xem / lưu tỷ giá và hoa hồng | `GET` / `PATCH /api/v1/admin/campaigns/pricing-settings` |
| Xem yêu cầu cá nhân | `GET /api/v1/buff-tuong-tac/my-requests` |
| Xem chi tiết yêu cầu cá nhân | `GET /api/v1/buff-tuong-tac/requests/:requestId` |
| Hủy yêu cầu còn PENDING | `POST /api/v1/campaigns/requests/:requestId/cancel` |
| Admin tạo hoặc cập nhật gói | `POST /api/v1/campaigns` hoặc `PATCH /api/v1/campaigns/:id` |
| Admin đối soát mã đơn | `PATCH /api/v1/campaigns/requests/:requestId/status` |

API công khai trả `inputType` (`QUANTITY` hoặc `COMMENTS`), `minQuantity`, `maxQuantity` và `pricePerThousand` (giá bán VND cho 1.000 lượt). Mã dịch vụ nhà cung cấp, loại dịch vụ gốc, giá nhập và giá tối thiểu của sản phẩm chỉ có ở API admin. Tạo và sửa gói không nhận giá: backend tự tính, xem [PATCH pricing-settings](PATCH_admin_campaigns_pricing_settings.md).

Gói thường:

```json
{ "targetAccount": "https://example.com/video", "requestedQuantity": 100 }
```

Gói bình luận tự nhập:

```json
{ "targetAccount": "https://example.com/video", "comments": ["Video hay!", "Cảm ơn bạn."] }
```

API trả HTTP 201 trong envelope chuẩn. Dữ liệu yêu cầu gồm `id`, `campaignId`, `targetMasked`, `status`, `requestedQuantity`, `completedQuantity`, `failedQuantity`, `unitPrice`, `currency`, `joinedAt` và `cancelledAt`. Khách không nhận hash của link, mã đơn nhà cung cấp, `metadata` và `statusHistory`. Khi đối soát yêu cầu `CHECKING` chưa có mã ngoài, admin gửi `status: PROCESSING` cùng `externalOrderId`.

## 2. Commerce Endpoints (Enhanced)

### 2.1. User Endpoints

#### `GET /api/v1/products/:id/inventory-items` (New; đã thay bởi `GET /api/v1/listings`, spec 008)
- **Description**: List available inventory items with preview images and metadata
- **Query params**:
  - `page` (int, default 1)
  - `pageSize` (int, default 20, max 50)
  - `sortBy` (string): `price`, `followerCount`, `rating` (default: `created_at`)
  - `sortOrder` (string): `asc`, `desc` (default: `desc`)
- **Response**:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "previewImages": [
          "https://cdn.example.com/inventory/uuid/profile.webp",
          "https://cdn.example.com/inventory/uuid/stats.webp"
        ],
        "publicMetadata": {
          "followerCount": 12500,
          "videoCount": 85,
          "niche": "Beauty & Makeup",
          "engagementRate": 0.045,
          "verifiedBadge": false,
          "lastActiveDate": "2026-12-05"
        },
        "rating": {
          "average": 4.5,
          "count": 23
        },
        "price": "500000.0000",
        "currency": "VND",
        "status": "AVAILABLE"
      }
    ],
    "total": 50,
    "page": 1,
    "pageSize": 20
  }
}
```

#### `POST /api/v1/reviews` (New)
- **Description**: Submit product review after purchase
- **Request body**:
```json
{
  "orderItemId": "uuid",
  "rating": 5,
  "comment": "Great account with real followers!"
}
```
- **Validation**:
  - Order must be COMPLETED
  - User must own the order
  - OrderItem not reviewed yet (UNIQUE constraint)
  - `rating` between 1-5
  - `comment` optional but non-empty if provided
- **Response**:
```json
{
  "success": true,
  "data": {
    "reviewId": "uuid",
    "rating": 5,
    "comment": "Great account with real followers!",
    "createdAt": "2026-12-07T10:00:00Z"
  }
}
```

#### `GET /api/v1/products/:id/reviews` (New)
- **Description**: Get product reviews with rating stats
- **Query params**:
  - `page` (int, default 1)
  - `pageSize` (int, default 20, max 50)
  - `sortBy` (string): `rating`, `createdAt` (default: `createdAt`)
  - `sortOrder` (string): `asc`, `desc` (default: `desc`)
- **Response**:
```json
{
  "success": true,
  "data": {
    "summary": {
      "averageRating": 4.5,
      "totalReviews": 150,
      "distribution": {
        "5": 100,
        "4": 30,
        "3": 15,
        "2": 3,
        "1": 2
      }
    },
    "items": [
      {
        "id": "uuid",
        "rating": 5,
        "comment": "Great account!",
        "reviewerName": "Nguyễn V***",
        "createdAt": "2026-12-07T10:00:00Z"
      }
    ],
    "total": 150,
    "page": 1,
    "pageSize": 20
  }
}
```

### 2.2. Admin Endpoints

#### `POST /api/v1/admin/inventory-items` (Enhanced)
- **Request body changes**:
  - Add `previewImages` (string[], required, min 1 image)
  - Add `publicMetadata` (object, required)
- **Example request**:
```json
{
  "productId": "uuid",
  "price": "120000.0000",
  "payload": {
    "username": "user123",
    "password": "SecureP@ss",
    "email": "user@example.com"
  },
  "previewImages": [
    "https://cdn.example.com/temp/upload1.jpg",
    "https://cdn.example.com/temp/upload2.jpg"
  ],
  "publicMetadata": {
    "followerCount": 12500,
    "videoCount": 85,
    "niche": "Beauty & Makeup",
    "engagementRate": 0.045,
    "verifiedBadge": false,
    "lastActiveDate": "2026-12-05"
  }
}
```

#### `POST /api/v1/admin/inventory-items/:id/images` (New)
- **Description**: Upload preview images for inventory item
- **Content-Type**: `multipart/form-data`
- **Request body**:
  - `images` (file[], max 5 images per request)
  - Each image max 5MB, formats: JPG, PNG, WebP
- **Response**:
```json
{
  "success": true,
  "data": {
    "uploaded": [
      {
        "originalName": "profile.jpg",
        "url": "https://cdn.example.com/inventory/uuid/profile.webp",
        "size": 245678
      }
    ],
    "previewImages": [
      "https://cdn.example.com/inventory/uuid/profile.webp",
      "https://cdn.example.com/inventory/uuid/stats.webp"
    ]
  }
}
```

#### `PATCH /api/v1/admin/inventory-items/:id` (Enhanced)
- **Request body changes**:
  - Add `publicMetadata` (object, optional): Update public metadata
- **Example**:
```json
{
  "publicMetadata": {
    "followerCount": 13000,
    "lastActiveDate": "2026-12-07"
  }
}
```

#### `DELETE /api/v1/admin/reviews/:id` (New, optional)
- **Description**: Delete review (moderation)
- **Response**:
```json
{
  "success": true,
  "message": "Review deleted successfully"
}
```

---

## 3. API Index Updates

Update [`specs/000-foundation/contracts/api-index.md`](../000-foundation/contracts/api-index.md):

### Buff tương tác

Dùng bảng endpoint và ví dụ body ở mục 1.

### Commerce section

Add new entries:

| Method | URL | Description | User stories |
| --- | --- | --- | --- |
| `GET` | `/api/v1/products/:id/inventory-items` | List inventory items with preview + metadata | US-COM-02 |
| `POST` | `/api/v1/reviews` | Submit product review | US-COM-07 |
| `GET` | `/api/v1/products/:id/reviews` | Get product reviews | US-COM-08 |
| `POST` | `/api/v1/admin/inventory-items/:id/images` | Upload inventory images | US-COM-ADM-03 |
| `DELETE` | `/api/v1/admin/reviews/:id` | Delete review (moderation) | US-COM-ADM-06 |

---

## 4. Implementation Priority

| Endpoint | Priority | Reason |
| --- | --- | --- |
| `POST /buff-tuong-tac/campaigns/:campaignId/requests` (refactor) | P0 | Core buff functionality |
| `GET /buff-tuong-tac/my-requests` (update response) | P0 | User needs to see progress |
| `GET /products/:id/inventory-items` | P0 | Core commerce browsing |
| `POST /reviews` | P0 | Core review functionality |
| `GET /products/:id/reviews` | P0 | Display reviews to users |
| `POST /admin/inventory-items` (enhance) | P0 | Admin upload inventory |
| `POST /admin/inventory-items/:id/images` | P1 | Image upload |
| `GET /admin/external-api/balance` | P2 | Monitoring |
| `POST /admin/external-api/sync-services` | P2 | Admin convenience |
| `DELETE /admin/reviews/:id` | P3 | Moderation |

---

## 5. Breaking Changes

### For Frontend

1. **Buff request endpoint renamed**: `/campaigns/:id/join` → `/buff-tuong-tac/campaigns/:campaignId/requests`
2. **Request body changed**: `targetAccount` cùng `requestedQuantity` hoặc `comments` theo gói
3. **Response format changed**: Add `completedQuantity`, `failedQuantity`, `externalOrderId` fields
4. **Inventory items endpoint**: New endpoint `/products/:id/inventory-items` với response structure hoàn toàn mới

### Migration Guide

```typescript
// Old (deprecated)
POST /api/v1/campaigns/:id/join
{
  "inviteCode": "@username",
  "quantity": 100
}

// New (current)
POST /api/v1/buff-tuong-tac/campaigns/:campaignId/requests
{
  "targetAccount": "https://example.com/video",
  "requestedQuantity": 100
}
```

---

**Next steps**: Implement API contracts theo priority list trên.
