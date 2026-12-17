> Nguồn: `docs/api/shopping/GET_cart.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Xem giỏ hàng

## Endpoint

- Method: `GET`
- URL: `/api/v1/cart`
- Module: `shopping`
- Auth: `User`
- User stories: `US-USR-10`

## Mô tả

Trả cart hiện tại của user; mỗi dòng là một tài khoản. Dòng có tài khoản không còn đang bán hoặc Kho ngừng bán vẫn trả về với `isPurchasable = false` để khách xóa; checkout từ chối dòng này.

Mỗi dòng gồm `id`, `inventoryItemId`, `price` (giá hiện tại của tài khoản), `isPurchasable`, `inventoryItem { previewImages, publicMetadata }`, `product { id, name, slug, imageUrl, warrantyDurationDays }`. Không còn `quantity`, `variant`, `availableQuantity`. Hợp đồng theo spec 008; việc triển khai đang thực hiện.

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- Không có.

### Headers

- `Authorization: Bearer <accessToken>` khi Auth là `User`, `Admin` hoặc `User/Admin`.
- `Idempotency-Key` khi mục idempotency bên dưới yêu cầu.
- Callback dùng `X-Signature`, `X-Timestamp` và `Idempotency-Key`, không dùng JWT.

## Validation

- UUID phải là string UUID hợp lệ.
- Datetime dùng ISO 8601.
- Money dùng decimal string, không âm; transaction amount phải lớn hơn 0.
- Enum phải dùng giá trị viết hoa đã định nghĩa trong `docs/database/entities.md`.
- Pagination dùng `page`, `pageSize`; response list dùng `items`, `total`, `page`, `pageSize`, `totalPages`.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "cart": {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
      "items": [
        {
          "id": "c1c1c1c1-62c7-4c2f-95bc-33d8312e7a7a",
          "inventoryItemId": "13b52889-31a9-45a8-92a4-42cde44138b2",
          "price": "120000.0000",
          "isPurchasable": true,
          "inventoryItem": { "previewImages": [], "publicMetadata": { "followerCount": 12500, "videoCount": 85, "niche": "Beauty" } },
          "product": { "id": "46b8b551-93b9-4a39-9289-b821da68921a", "name": "TikTok · Kênh du lịch", "slug": "tiktok-du-lich", "imageUrl": null, "warrantyDurationDays": 7 }
        }
      ]
    }
  },
  "message": "OK",
  "errorCode": null
}
```

### Error example

```json
{
  "success": false,
  "data": null,
  "message": "Dữ liệu không hợp lệ.",
  "errorCode": "VALIDATION_ERROR"
}
```

### Error codes

- `VALIDATION_ERROR`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `CONFLICT`
- `IDEMPOTENCY_REPLAYED`
- `CONCURRENT_MODIFICATION`

## Ràng buộc nghiệp vụ

- Cart item trỏ tới `InventoryItem` (mỗi dòng giỏ là một tài khoản); không có `quantity`; không trùng tài khoản trong cùng giỏ (unique `(cartId, inventoryItemId)`). Cập nhật theo spec 008.
- Favorite unique theo `(accountId, productId)`.
- Product view có thể gắn với account hoặc anonymous `sessionId`.
- Response phải dùng envelope chuẩn và chỉ trả dữ liệu thuộc quyền truy cập của caller.

## Idempotency

GET endpoint là read-only và có thể retry an toàn.

## Transaction & concurrency

- Read endpoint không mở transaction dài.
- Write endpoint phải dùng transaction khi thay đổi nhiều bảng hoặc đụng wallet, inventory, voucher, order, session, dispatch, warranty.
- Concurrent update phải trả `409 CONCURRENT_MODIFICATION` hoặc error chuyên biệt hơn nếu phát hiện xung đột nghiệp vụ.

## Dữ liệu nhạy cảm

- Không trả `passwordHash`, refresh-token hash, `encryptedPayload`, tool credentials hoặc payload giao hàng của user khác.
- Secret/config nhạy cảm phải redacted trong response và audit diff.

## Audit

Không bắt buộc, trừ khi service phát sinh thay đổi tiền/order do workflow nội bộ.

## Liên kết

- Conventions: [../conventions.md](../../../000-foundation/contracts/api-conventions.md)
- Source: [../../database/userStory.md](../../../000-foundation/contracts/user-story.md), [../../database/entities.md](../../../000-foundation/contracts/entities.md)
