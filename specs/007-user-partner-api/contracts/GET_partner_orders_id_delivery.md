# GET /api/v1/partner/orders/{id}/delivery

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/orders/{id}/delivery`

## Mô tả

Giải mã và bàn giao thông tin tài khoản TikTok đã mua cho đúng chủ sở hữu đơn hàng đối tác qua scope `orders:read`.

## Request

Header `X-API-Key` hợp lệ, scope `orders:read`. Path `id` (UUID đơn hàng).

## Validation

`id` UUID hợp lệ.

## Response

`200` với header `Cache-Control: no-store` và body `createApiResponse({ orderId, orderNumber, deliveredAt, items: [{ orderItemId, productId, productName, quantity, deliveredAccounts }] })`. Trả `404 NOT_FOUND` nếu không tồn tại hoặc khác owner; trả `409 ORDER_NOT_DELIVERABLE` nếu đơn không ở trạng thái `PAID` + `COMPLETED`.

## Ràng buộc nghiệp vụ

Chỉ bàn giao khi `order.accountId === req.partnerAuth.accountId`, `order.partnerApiKeyId != null`, `order.paymentStatus === 'PAID'`, và `order.status === 'COMPLETED'`. Hoàn tiền hoặc hủy (`REFUNDED`/`CANCELLED`) sẽ bị từ chối truy cập payload.

## Idempotency

Read-only, an toàn khi lấy lại nhiều lần chừng nào đơn còn ở trạng thái cho phép giao.

## Transaction & concurrency

Đọc `Order` + `OrderItem` + `InventoryItem` được gán và giải mã `encryptedPayload` qua `InventoryService.decryptDeliveryPayload`.

## Dữ liệu nhạy cảm

Chứa thông tin đăng nhập tài khoản (`payload`), vì vậy trả header `Cache-Control: no-store`, redact khỏi mọi `LoggingInterceptor` (`deliveryPayload`/`payload`), và không lưu nội dung giải mã vào `partner_request_logs`.

## Audit

Ghi `partner_request_logs` chỉ gồm `accountId`, `apiKeyId`, `path`, `statusCode`, `ipAddress`, `durationMs` (tuyệt đối không ghi payload).
