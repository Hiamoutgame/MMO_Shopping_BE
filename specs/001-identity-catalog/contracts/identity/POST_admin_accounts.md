# Admin tạo account

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/accounts`
- Module: `identity`
- Auth: `Admin`
- User stories: `US-ADM-03`

## Mô tả

Tạo account user/admin theo role hợp lệ, không nhận password hash.

> **Đã triển khai tạm ngừng — 23/10/2026:** `roleCode` chỉ nhận USER/ADMIN (chuẩn hóa chữ hoa); SELLER/role lạ bị từ chối HTTP 400 ở DTO và service. `AccountService.create()` chỉ tìm role được khởi tạo trước, không tự tạo role từ input. Format lỗi HTTP vẫn theo filter chung hiện có; các JSON bên dưới là đặc tả thiết kế. Xem [bản thay đổi](../../../004-single-owner-shop/history/changes/seller-role-disabled-2026-10-23.md).

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `email`: bắt buộc trừ khi có dấu `?`.
- `password`: bắt buộc trừ khi có dấu `?`.
- `roleCode`: bắt buộc, enum đích `USER` hoặc `ADMIN`; không nhận `SELLER`.
- `displayName?`: bắt buộc trừ khi có dấu `?`.
- `status?`: bắt buộc trừ khi có dấu `?`.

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
    "account": {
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

- Register tạo `Account` role `USER`, `Cart` và `Wallet` VND trong cùng transaction; email trùng trả `409 EMAIL_ALREADY_EXISTS`.
- Refresh token luôn lưu dạng hash, rotate token sau mỗi lần dùng; phát hiện reuse phải revoke toàn bộ token family.
- Logout thu hồi session hiện tại; logout-all thu hồi toàn bộ session còn hiệu lực của account.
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
