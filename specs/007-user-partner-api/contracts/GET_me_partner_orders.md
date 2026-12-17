# GET /api/v1/me/partner/orders

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/partner/orders`

## Mô tả

User xem danh sách các đơn hàng đã đặt qua Partner API V1 của tài khoản mình trên giao diện `/account/api`.

## Request

JWT `USER`. Query: `status?` (`OrderStatus`), `partnerReference?`, `page?` (mặc định 1), `pageSize?` (mặc định 20, tối đa 100).

## Validation

`status` thuộc `OrderStatus` hợp lệ nếu truyền; `partnerReference` tối đa 120 ký tự; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ id, orderNumber, status, paymentStatus, paymentMethod, subtotal, discountAmount, totalAmount, refundedAmount, currency, partnerApiKeyId, partnerReference, placedAt, paidAt, deliveredAt, items }`.

## Ràng buộc nghiệp vụ

Chỉ lọc `accountId = req.user.id` và `partnerApiKeyId IS NOT NULL`. Tiền dùng decimal string `numeric(19,4)`.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc sắp xếp `paidAt DESC NULLS LAST, id DESC`.

## Dữ liệu nhạy cảm

Không trả `encryptedPayload` hoặc `deliveryPayload` tại endpoint liệt kê này.

## Audit

Read-only.
