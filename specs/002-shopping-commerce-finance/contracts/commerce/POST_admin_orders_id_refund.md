> Nguồn: `docs/api/commerce/POST_admin_orders_id_refund.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Admin hoàn tiền order

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/orders/{id}/refund`
- Module: `commerce`
- Auth: `Admin`
- User stories: `US-ADM-04, US-ADM-05`

## Mô tả

Hoàn tiền và cập nhật payment/order status. Cách hoàn phụ thuộc phương thức thanh toán của đơn:

| Đơn | Cách hoàn | Ví |
| --- | --- | --- |
| Trả bằng ví | Hệ thống cộng lại ví khách qua ledger idempotent | Cộng ví khách |
| `SEPAY_DIRECT` | Admin tự chuyển khoản ngoài hệ thống trước, rồi gọi API này để ghi nhận | Không đụng ví nào |

## Request

### Path params

- `id`: UUID/string định danh tài nguyên trong URL.

### Query params

- Không có.

### Body

- `amount?`: số tiền hoàn. Bỏ trống thì hoàn hết phần còn lại.
- `reason`: lý do, 3 đến 500 ký tự. Bắt buộc với đơn `SEPAY_DIRECT`. Với đơn ví, backend hiện chưa từ chối khi thiếu.
- `bankReference?`: mã giao dịch ngân hàng của lần chuyển hoàn, 3 đến 100 ký tự. Bắt buộc với đơn `SEPAY_DIRECT`.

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
    "refundTransaction": {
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
- `INVALID_REFUND_AMOUNT`: số tiền vượt phần còn được hoàn.
- `MANUAL_REFUND_DETAILS_REQUIRED`: đơn `SEPAY_DIRECT` thiếu `reason` hoặc `bankReference`.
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

Client bắt buộc gửi header `Idempotency-Key`; replay hợp lệ trả lại resource đã tạo hoặc trạng thái retry trước đó.

## Transaction & concurrency

- Read endpoint không mở transaction dài.
- Write endpoint phải dùng transaction khi thay đổi nhiều bảng hoặc đụng wallet, inventory, voucher, order, session, dispatch, warranty.
- Concurrent update phải trả `409 CONCURRENT_MODIFICATION` hoặc error chuyên biệt hơn nếu phát hiện xung đột nghiệp vụ.

## Dữ liệu nhạy cảm

- Không trả `passwordHash`, refresh-token hash, `encryptedPayload`, tool credentials hoặc payload giao hàng của user khác.
- Secret/config nhạy cảm phải redacted trong response và audit diff.

## Audit

Có. Hoàn tiền ghi `ORDER_REFUND` với `amount`, `method` (`WALLET` hoặc `MANUAL_BANK_TRANSFER`), `reason`, `bankReference`. Ghi `AdminAuditLog` cho thao tác tạo/cập nhật/xóa hoặc thay đổi tiền/order/inventory/integration/warranty.

## Liên kết

- Conventions: [../conventions.md](../../../000-foundation/contracts/api-conventions.md)
- Source: [../../database/userStory.md](../../../000-foundation/contracts/user-story.md), [../../database/entities.md](../../../000-foundation/contracts/entities.md)
