# Admin liệt kê ticket

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/tickets`
- Module: `support`
- Auth: `Admin`
- User stories: `US-ADM-08`

## Mô tả

Liệt kê ticket toàn hệ thống.

## Request

### Path params

- Không có.

### Query params

- `page`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `pageSize`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `status?`: `OPEN | PENDING_ADMIN | PENDING_USER | RESOLVED | CLOSED`.
- `accountId?`: UUID tài khoản khách hàng.
- `search?`: chuỗi tìm kiếm theo tiêu đề ticket (`subject`), email khách, tên hiển thị (`displayName`), hoặc mã ticket (`id`).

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
    "items": [
      {
        "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
        "accountId": "7a8f7a6e-62c7-4c2f-95bc-33d8312e7a7b",
        "account": {
          "id": "7a8f7a6e-62c7-4c2f-95bc-33d8312e7a7b",
          "email": "customer@example.com",
          "displayName": "Nguyễn Văn A"
        },
        "subject": "Cần hỗ trợ đơn hàng",
        "status": "OPEN",
        "lastMessageAt": "2026-12-15T08:00:00.000Z",
        "metadata": null,
        "createdAt": "2026-12-15T08:00:00.000Z",
        "updatedAt": "2026-12-15T08:00:00.000Z"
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

- Ticket V1 dùng REST polling; user chỉ xem ticket/claim của chính mình, admin xem toàn hệ thống.
- Warranty claim phải gắn với order item thuộc user, inventory đã bán và còn hạn bảo hành snapshot.
- Admin approve/reject/fulfill warranty phải audit; replacement inventory không được cấp trùng.
- Endpoint list phải phân trang theo envelope chuẩn và không trả dữ liệu ngoài quyền truy cập.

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
