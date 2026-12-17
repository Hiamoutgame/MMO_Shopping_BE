# Chi tiết sản phẩm public

## Endpoint

- Method: `GET`
- URL: `/api/v1/products/{id}`
- Module: `catalog`
- Auth: `Public`
- User stories: `US-USR-06`

## Mô tả

Trả mô tả, ảnh, category, giá thấp nhất, số tài khoản khả dụng và thời hạn bảo hành của Kho (không còn variant, spec 008).

## Request

### Path params

- `id`: UUID/string định danh tài nguyên trong URL.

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
    "product": {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
      "name": "ChatGPT Plus 1 tháng",
      "slug": "chatgpt-plus-1-thang",
      "description": "Tài khoản ChatGPT Plus dùng trong 1 tháng.",
      "imageUrls": ["https://cdn.example.com/1.png"],
      "minPrice": "190000",
      "totalAvailable": 12,
      "categories": [
        { "id": "cat-ai-uuid", "name": "Tài khoản AI", "slug": "tai-khoan-ai" }
      ],
      "warrantyDurationDays": 30
    }
  },
  "message": "OK",
  "errorCode": null
}
```

Không còn `variants` (spec 008). `minPrice` (decimal string, `null` khi hết hàng) là giá thấp nhất trong các tài khoản đang bán (khả dụng, giá lớn hơn 0) của Kho; `totalAvailable` là số tài khoản đó; `warrantyDurationDays` là thời hạn bảo hành chung của Kho (`null` = không bảo hành). Từng tài khoản và giá riêng lấy qua `GET /api/v1/listings?productId=`.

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

- Public list chỉ trả `Product` (Kho) `ACTIVE`, chưa soft delete và còn tài khoản đang bán (spec 008: không còn biến thể).
- V1 không có domain đánh giá, nên không nhận filter theo điểm đánh giá.
- Admin thay đổi product/category phải ghi `AdminAuditLog`.
- Response phải dùng envelope chuẩn và chỉ trả dữ liệu thuộc quyền truy cập của caller.

## Idempotency

GET endpoint là read-only và có thể retry an toàn.

## Transaction & concurrency

- Read endpoint không mở transaction dài.
- Write endpoint phải dùng transaction khi thay đổi nhiều bảng hoặc đụng wallet, inventory, voucher, order, session, dispatch, warranty.
- Concurrent update phải trả `409 CONCURRENT_MODIFICATION` hoặc error chuyên biệt hơn nếu phát hiện xung đột nghiệp vụ.

## Dữ liệu nhạy cảm

- Không trả trạng thái nội bộ, giá vốn, giá bán tối thiểu và mốc tạo/cập nhật.
- Không trả `passwordHash`, refresh-token hash, `encryptedPayload`, tool credentials hoặc payload giao hàng của user khác.
- Secret/config nhạy cảm phải redacted trong response và audit diff.

## Audit

Không bắt buộc, trừ khi service phát sinh thay đổi tiền/order do workflow nội bộ.

## Liên kết

- Conventions: [../conventions.md](../../../000-foundation/contracts/api-conventions.md)
- Source: [../../database/userStory.md](../../../000-foundation/contracts/user-story.md), [../../database/entities.md](../../../000-foundation/contracts/entities.md)
