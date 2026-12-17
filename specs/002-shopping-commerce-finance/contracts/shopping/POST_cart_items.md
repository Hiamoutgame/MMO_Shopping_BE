> Nguồn: `docs/api/shopping/POST_cart_items.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Thêm item vào cart

## Endpoint

- Method: `POST`
- URL: `/api/v1/cart/items`
- Module: `shopping`
- Auth: `User`
- User stories: `US-USR-10`

## Mô tả

Thêm một tài khoản (`InventoryItem`) đang bán vào giỏ. Thêm lại tài khoản đã có trong giỏ là idempotent: trả `200` với dòng hiện có, không tạo dòng mới. Thêm giỏ không giữ chỗ tài khoản. Hợp đồng theo spec 008 (FR-007, FR-008); việc triển khai đang thực hiện.

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `inventoryItemId`: UUID bắt buộc, trỏ tới tài khoản đang bán (`AVAILABLE`, `price > 0`, Kho `ACTIVE`, là Kho TikTok). Không còn `variantId`, `quantity`.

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

### Success `201` (dòng mới) hoặc `200` (tài khoản đã có trong giỏ)

```json
{
  "success": true,
  "data": {
    "cartItem": {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
      "inventoryItemId": "13b52889-31a9-45a8-92a4-42cde44138b2"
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

- `INVENTORY_NOT_AVAILABLE` (400): tài khoản không còn đang bán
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

Không yêu cầu `Idempotency-Key`. Thêm trùng tài khoản được chặn bằng unique `(cartId, inventoryItemId)` và trả `200` với dòng hiện có.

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
