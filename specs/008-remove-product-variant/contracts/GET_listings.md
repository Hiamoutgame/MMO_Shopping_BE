# Lưới tài khoản TikTok đang bán

## Endpoint

- Method: `GET`
- URL: `/api/v1/listings`
- Module: `catalog`
- Auth: Public
- User stories: spec 008 US1 (REQ-02)

## Mô tả

Trả danh sách tài khoản TikTok đang bán, mỗi phần tử là một ô trên lưới. Thay cho hợp đồng chưa triển khai `GET /products/:productId/inventory-items` của spec 004.

## Request

### Path params

- Không có.

### Query params

| Tham số | Kiểu | Mặc định | Ghi chú |
|---|---|---|---|
| `productId` | UUID | — | Lọc theo Kho |
| `categoryId` | UUID | — | Lọc theo danh mục của Kho |
| `search` | string ≤ 100 | — | Không phân biệt hoa thường, khớp tên Kho hoặc `publicMetadata.niche` |
| `minPrice`, `maxPrice` | decimal string ≥ 0 | — | Áp lên `price` của tài khoản; `minPrice ≤ maxPrice` |
| `sort` | `newest` \| `price_asc` \| `price_desc` | `newest` | `newest` theo `createdAt` giảm dần; hòa thì theo `id` |
| `page` | int ≥ 1 | 1 | |
| `pageSize` | int 1–100 | 20 | |

### Body

- Không có.

### Headers

- Không yêu cầu.

## Validation

- UUID sai định dạng, `pageSize > 100`, `sort` lạ, giá âm hoặc `minPrice > maxPrice` → `400 VALIDATION_ERROR`.
- Tham số lạ → `400 VALIDATION_ERROR` (`forbidNonWhitelisted`).

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "13b52889-31a9-45a8-92a4-42cde44138b2",
        "productId": "46b8b551-93b9-4a39-9289-b821da68921a",
        "productName": "TikTok · Kênh du lịch",
        "productSlug": "tiktok-du-lich",
        "price": "120000.0000",
        "warrantyDurationDays": 7,
        "previewImages": ["https://cdn.example.com/b1.webp"],
        "publicMetadata": { "followerCount": 12500, "videoCount": 48, "niche": "Du lịch" },
        "createdAt": "2026-12-17T03:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20,
    "totalPages": 1
  },
  "message": "OK",
  "errorCode": null
}
```

`id` là `inventoryItemId`, dùng cho `POST /cart/items` và `GET /listings/:inventoryItemId`.

### Error example

```json
{ "success": false, "data": null, "message": "pageSize must not be greater than 100", "errorCode": "VALIDATION_ERROR" }
```

### Error codes

- `VALIDATION_ERROR`

## Ràng buộc nghiệp vụ

- Chỉ trả tài khoản đang bán: `status = AVAILABLE`, `price > 0`, Kho `ACTIVE`, Kho chưa xóa, slug Kho không bắt đầu `buff-` (BIZ-UI-02).
- Tài khoản `RESERVED` (đang chờ QR), `SOLD`, `VOID` không xuất hiện.
- Kho không tồn tại trong `productId` → danh sách rỗng, không lỗi.

## Idempotency

Không áp dụng (chỉ đọc).

## Transaction & concurrency

Một truy vấn đọc có phân trang, không mở transaction. Trạng thái có thể đổi ngay sau khi trả; checkout kiểm tra lại (spec 008 FR-009).

## Dữ liệu nhạy cảm

Không trả `encryptedPayload`, `encryptionKeyVersion`, `costPrice`, `metadata`, `orderItemId`, `reservedUntil`. Response dựng bằng hàm serialize riêng chỉ chứa các trường trong ví dụ (BIZ-09, Hiến pháp III).

## Audit

Không ghi audit.

## Liên kết

- [spec 008](../spec.md), [data-model](../data-model.md), [chi tiết](GET_listings_id.md)
- Conventions: [api-conventions](../../000-foundation/contracts/api-conventions.md)
