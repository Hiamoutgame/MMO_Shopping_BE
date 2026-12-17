> Nguồn: `docs/api/commerce/POST_admin_vouchers.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Admin tạo voucher

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/vouchers`
- Module: `commerce`
- Auth: `Admin`
- User stories: `US-USR-13`

## Mô tả

Tạo voucher giảm giá.

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `code`: bắt buộc trừ khi có dấu `?`.
- `discountType`: bắt buộc trừ khi có dấu `?`.
- `discountValue`: bắt buộc trừ khi có dấu `?`.
- `startsAt`: bắt buộc trừ khi có dấu `?`.
- `endsAt`: bắt buộc trừ khi có dấu `?`.
- `minOrderAmount?`: bắt buộc trừ khi có dấu `?`.
- `usageLimit?`: bắt buộc trừ khi có dấu `?`.
- `perAccountLimit?`: bắt buộc trừ khi có dấu `?`.
- `active`: bắt buộc trừ khi có dấu `?`.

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

### Success `201`

```json
{
  "success": true,
  "data": {
    "voucher": {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a"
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

- Checkout lock wallet và inventory, snapshot giá/bảo hành, áp voucher qua `VoucherRedemption`, ghi ledger và chống bán trùng trong cùng transaction.
- Voucher phải active, trong thời gian hiệu lực, đạt minimum amount, còn global limit và per-account limit.
- Checkout/refund/status update của admin phải có audit; checkout/refund/retry cần `Idempotency-Key`.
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
