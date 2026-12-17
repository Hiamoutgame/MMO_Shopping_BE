# Chi tiết một tài khoản TikTok đang bán

## Endpoint

- Method: `GET`
- URL: `/api/v1/listings/:inventoryItemId`
- Module: `catalog`
- Auth: Public
- User stories: spec 008 US1 (REQ-02, REQ-03)

## Mô tả

Trả thông tin công khai của một tài khoản đang bán để hiện trang chi tiết trước khi thêm vào giỏ.

## Request

### Path params

- `inventoryItemId`: UUID.

### Query params

- Không có.

### Body

- Không có.

### Headers

- Không yêu cầu.

## Validation

- `inventoryItemId` sai định dạng UUID → `400 VALIDATION_ERROR`.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "listing": {
      "id": "13b52889-31a9-45a8-92a4-42cde44138b2",
      "productId": "46b8b551-93b9-4a39-9289-b821da68921a",
      "productName": "TikTok · Kênh du lịch",
      "productSlug": "tiktok-du-lich",
      "productDescription": "Kênh video du lịch Việt Nam.",
      "productImageUrls": ["https://cdn.example.com/products/travel-01.webp"],
      "price": "120000.0000",
      "warrantyDurationDays": 7,
      "previewImages": ["https://cdn.example.com/b1.webp", "https://cdn.example.com/b2.webp"],
      "publicMetadata": { "followerCount": 12500, "videoCount": 48, "niche": "Du lịch" },
      "createdAt": "2026-12-17T03:00:00.000Z"
    }
  },
  "message": "OK",
  "errorCode": null
}
```

### Error example

```json
{ "success": false, "data": null, "message": "Listing not found.", "errorCode": "NOT_FOUND" }
```

### Error codes

- `VALIDATION_ERROR`
- `NOT_FOUND`: không tồn tại hoặc không đang bán (đã bán, đang giữ, hủy, giá 0, Kho ngừng bán, Kho Buff). Không phân biệt các lý do để không lộ trạng thái kho.

## Ràng buộc nghiệp vụ

- Cùng điều kiện "đang bán" với [GET_listings.md](GET_listings.md).

## Idempotency

Không áp dụng (chỉ đọc).

## Transaction & concurrency

Một truy vấn đọc, không transaction.

## Dữ liệu nhạy cảm

Như [GET_listings.md](GET_listings.md): không trả payload, giá vốn, metadata nội bộ, liên kết đơn.

## Audit

Không ghi audit.

## Liên kết

- [spec 008](../spec.md), [data-model](../data-model.md)
- Conventions: [api-conventions](../../000-foundation/contracts/api-conventions.md)
