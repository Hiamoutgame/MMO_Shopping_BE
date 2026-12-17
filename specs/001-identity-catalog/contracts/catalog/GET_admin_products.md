# Admin liệt kê product

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/products`
- Module: `catalog`
- Auth: `Admin`
- User stories: `US-ADM-01`

## Mô tả

Tìm kiếm và lọc product (Kho) theo category/status. Mỗi item không còn `variants` (spec 008); có `warrantyDurationDays`, `availableCount` (tài khoản đang bán) và `inventoryCount` (tổng tài khoản trong Kho). Theo `BIZ-UI-02`, endpoint này **chỉ trả Sản phẩm TikTok** và lọc bỏ hoàn toàn sản phẩm nội bộ `buff-<slug>` của module Buff tương tác.

## Request

### Path params

- Không có.

### Query params

- `page`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `pageSize`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `search?`: theo kiểu dữ liệu phù hợp; optional nếu có dấu `?`.
- `status?`: theo kiểu dữ liệu phù hợp; optional nếu có dấu `?`.
- `categoryId?`: theo kiểu dữ liệu phù hợp; optional nếu có dấu `?`.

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
        "name": "ChatGPT Plus 1 tháng",
        "status": "ACTIVE",
        "warrantyDurationDays": 30,
        "availableCount": 12,
        "inventoryCount": 20
      }
    ],
    "total": 0,
    "page": 1,
    "pageSize": 20,
    "totalPages": 0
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
