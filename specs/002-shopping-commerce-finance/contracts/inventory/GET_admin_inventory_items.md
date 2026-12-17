> Nguồn: `docs/api/inventory/GET_admin_inventory_items.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Admin liệt kê inventory

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/inventory-items`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02`

## Mô tả

Liệt kê inventory item (chỉ thuộc **Sản phẩm TikTok**, lọc bỏ `buff-*`, `BIZ-UI-03`), trả kèm `costPrice` (chỉ admin), không bao giờ trả `encryptedPayload` hay `payload`.

Kho là kho chung của shop; `ADMIN` là chủ shop được quản lý kho, không cần role/hồ sơ seller. Đối chiếu `AdminInventoryController` và `InventoryService.findAll()` ngày 23/10/2026; xem [nghiệp vụ](../../../004-single-owner-shop/contracts/business/single-owner-shop.md).

## Request

### Path params

- Không có.

### Query params

- `page`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `pageSize`: theo kiểu dữ liệu phù hợp; `page >= 1`, `pageSize` trong giới hạn hệ thống.
- `productId?`: UUID Kho tùy chọn (thay `productVariantId`, spec 008).
- `status?`: theo kiểu dữ liệu phù hợp; optional nếu có dấu `?`.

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
    "items": [],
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

- Mỗi phần tử trả `productId`, `price`, `product { id, name, slug }`, không còn `productVariantId`.
- `InventoryItem.encryptedPayload` không bao giờ xuất hiện trong list response; detail admin cũng chỉ trả metadata giao hàng đã được redaction.
- Status transition phải hợp lệ: `AVAILABLE -> RESERVED -> SOLD`, `AVAILABLE/RESERVED -> VOID`; không chuyển `SOLD` về `AVAILABLE`.
- Mỗi thay đổi inventory của admin phải ghi audit.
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
