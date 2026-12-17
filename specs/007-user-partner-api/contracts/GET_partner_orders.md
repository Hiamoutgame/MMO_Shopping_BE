# GET /api/v1/partner/orders

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/orders`

## Mô tả

Đối tác lấy danh sách đơn hàng đã đặt qua Partner API V1 của tài khoản mình.

## Request

Header `X-API-Key` hợp lệ, scope `orders:read`. Query: `status?` (`OrderStatus`), `partnerReference?`, `page?`, `pageSize?`.

## Validation

`status` thuộc enum `OrderStatus` nếu truyền; `partnerReference` tối đa 120 ký tự; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ orderId, orderNumber, partnerApiKeyId, partnerReference, status, paymentStatus, totalAmount, refundedAmount, currency, paidAt, deliveredAt, createdAt, items: [{ id, productId, productName, variantName, sku, unitPrice, quantity, totalAmount }] }`. `variantName`, `sku` là `null` với đơn tạo sau spec 008.

## Ràng buộc nghiệp vụ

Chỉ lọc `accountId = req.partnerAuth.accountId` và `partnerApiKeyId IS NOT NULL`. Tiền dùng decimal string `numeric(19,4)`.

## Idempotency

Read-only.

## Transaction & concurrency

Đọc phân trang ổn định theo `placedAt DESC, id DESC`.

## Dữ liệu nhạy cảm

Không trả `encryptedPayload` hay `deliveryPayload` trong danh sách đơn.

## Audit

Ghi `partner_request_logs`.
