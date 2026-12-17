# Admin cập nhật product

## Endpoint

- Method: `PATCH`
- URL: `/api/v1/admin/products/{id}`
- Module: `catalog`
- Auth: `Admin`
- User stories: `US-ADM-01`

## Mô tả

Cập nhật product, trạng thái bán và chính sách category.

## Request

### Path params

- `id`: UUID/string định danh tài nguyên trong URL.

### Query params

- Không có.

### Body

- `name?`: bắt buộc trừ khi có dấu `?`.
- `slug?`: bắt buộc trừ khi có dấu `?`.
- `description?`: bắt buộc trừ khi có dấu `?`.
- `imageUrls?`: bắt buộc trừ khi có dấu `?`.
- `categoryIds?`: bắt buộc trừ khi có dấu `?`.
- `primaryCategoryId?`: bắt buộc trừ khi có dấu `?`.
- `status?`: bắt buộc trừ khi có dấu `?`.
- `warrantyDurationDays?`: số nguyên `>= 0` hoặc `null` (không bảo hành); áp dụng cho mọi tài khoản trong Kho (spec 008). Đổi giá trị chỉ ảnh hưởng đơn mua sau đó.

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
      "warrantyDurationDays": 30,
      "availableCount": 0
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

- Public list chỉ trả `Product` (Kho) `ACTIVE`, chưa soft delete và còn tài khoản đang bán (spec 008: không còn biến thể).
- V1 không có domain đánh giá, nên không nhận filter theo điểm đánh giá.
- Admin thay đổi product/category phải ghi `AdminAuditLog`.
- Response phải dùng envelope chuẩn và chỉ trả dữ liệu thuộc quyền truy cập của caller.

## Idempotency

Không yêu cầu idempotency key riêng; vẫn phải tránh tạo trùng bằng unique constraint/domain constraint nếu có.

## Transaction & concurrency

- Read endpoint không mở transaction dài.
- Write endpoint phải dùng transaction khi thay đổi nhiều bảng hoặc đụng wallet, inventory, voucher, order, session, dispatch, warranty.
- Concurrent update phải trả `409 CONCURRENT_MODIFICATION` hoặc error chuyên biệt hơn nếu phát hiện xung đột nghiệp vụ.

## Dữ liệu nhạy cảm

- Không trả `passwordHash`, refresh-token hash, `encryptedPayload`, tool credentials hoặc payload giao hàng của user khác.
- Secret/config nhạy cảm phải redacted trong response và audit diff.

## Audit

Có. Ghi `AdminAuditLog` cho thao tác tạo/cập nhật/xóa hoặc thay đổi tiền/order/inventory/integration/warranty.

## Liên kết

- Conventions: [../conventions.md](../../../000-foundation/contracts/api-conventions.md)
- Source: [../../database/userStory.md](../../../000-foundation/contracts/user-story.md), [../../database/entities.md](../../../000-foundation/contracts/entities.md)
