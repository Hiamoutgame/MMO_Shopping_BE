> Nguồn: `docs/api/commerce/GET_admin_orders_id.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Admin xem order

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/orders/{id}`
- Module: `commerce`
- Auth: `Admin`
- User stories: `US-ADM-04`

## Mô tả

Xem chi tiết order, ledger liên quan và fulfillment state.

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
    "order": {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
      "accountId": "7a8f7a6e-62c7-4c2f-95bc-33d8312e7a7b",
      "voucherId": null,
      "orderNumber": "ORD-20261215-0001",
      "orderType": "STANDARD",
      "status": "COMPLETED",
      "paymentStatus": "PAID",
      "paymentMethod": "WALLET",
      "paymentCode": null,
      "email": "customer@example.com",
      "paidAt": "2026-12-15T08:00:00.000Z",
      "deliveredAt": "2026-12-15T08:00:01.000Z",
      "expiresAt": null,
      "subtotal": "100000.0000",
      "discountAmount": "0.0000",
      "totalAmount": "100000.0000",
      "refundedAmount": "0.0000",
      "currency": "VND",
      "placedAt": "2026-12-15T08:00:00.000Z",
      "items": []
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

- Dòng đơn (`items[]`) có `productId` (Kho) và là một tài khoản mỗi dòng với đơn mới (`quantity = 1`). `variantName`, `sku` có thể `null` với đơn tạo sau spec 008; đơn cũ giữ nguyên giá trị đã chụp, `quantity` có thể lớn hơn 1.
- Checkout lock wallet và inventory, snapshot giá/bảo hành, áp voucher qua `VoucherRedemption`, ghi ledger và chống bán trùng trong cùng transaction.
- Voucher phải active, trong thời gian hiệu lực, đạt minimum amount, còn global limit và per-account limit.
- Checkout/refund/status update của admin phải có audit; checkout/refund/retry cần `Idempotency-Key`.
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

Có. Ghi `AdminAuditLog` cho thao tác tạo/cập nhật/xóa hoặc thay đổi tiền/order/inventory/integration/warranty.

## Liên kết

- Conventions: [../conventions.md](../../../000-foundation/contracts/api-conventions.md)
- Source: [../../database/userStory.md](../../../000-foundation/contracts/user-story.md), [../../database/entities.md](../../../000-foundation/contracts/entities.md)
