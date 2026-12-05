> Nguồn: `docs/api/finance/POST_callbacks_payment_provider.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Payment provider callback

## Endpoint

- Method: `POST`
- URL: `/api/v1/callbacks/payment-providers/{provider}`
- Module: `finance`
- Auth: `Callback`
- User stories: `US-USR-11`

## Mô tả

Nhận callback cổng thanh toán, verify signature và cộng ví idempotent.

## Request

### Path params

- `provider`: UUID/string định danh tài nguyên trong URL.

### Query params

- Không có.

### Body

- `providerTransactionId`: bắt buộc trừ khi có dấu `?`.
- `amount`: bắt buộc trừ khi có dấu `?`.
- `currency`: bắt buộc trừ khi có dấu `?`.
- `status`: bắt buộc trừ khi có dấu `?`.
- `paidAt`: bắt buộc trừ khi có dấu `?`.
- `signature`: bắt buộc trừ khi có dấu `?`.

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
    "callbackResult": {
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

- Money dùng decimal string, currency mặc định `VND`.
- Payment callback verify signature/timestamp/idempotency; callback lặp không cộng tiền lần hai.
- Mọi thay đổi tiền phải ghi `WalletTransaction` và audit khi do admin kích hoạt.
- Response phải dùng envelope chuẩn và chỉ trả dữ liệu thuộc quyền truy cập của caller.

## Idempotency

Bắt buộc dùng `Idempotency-Key` hoặc khóa duy nhất từ provider/external request; replay trả cùng kết quả đã xử lý.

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
