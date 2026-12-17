# GET /api/v1/partner/orders/{id}

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/orders/{id}`

## Mô tả

Đối tác tra cứu chi tiết một đơn hàng đối tác theo UUID đơn hàng.

## Request

Header `X-API-Key` hợp lệ, scope `orders:read`. Path `id` (UUID đơn hàng).

## Validation

`id` là UUID hợp lệ.

## Response

`200` `createApiResponse({ orderId, orderNumber, partnerApiKeyId, partnerReference, status, paymentStatus, subtotal, discountAmount, totalAmount, refundedAmount, currency, paidAt, deliveredAt, createdAt, items })`. Trả `404 NOT_FOUND` nếu không tìm thấy đơn đối tác thuộc tài khoản sở hữu key.

## Ràng buộc nghiệp vụ

Kiểm tra quyền sở hữu `order.accountId === req.partnerAuth.accountId && order.partnerApiKeyId != null`.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc theo khóa chính `orders.id` và join `order_items`.

## Dữ liệu nhạy cảm

Không trả `encryptedPayload` hoặc `deliveryPayload` ở endpoint này; phải dùng `/delivery`.

## Audit

Ghi `partner_request_logs`.
