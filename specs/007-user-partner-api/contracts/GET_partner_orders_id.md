# GET /api/v1/partner/orders/{id}

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/orders/{id}`

## Mô tả

Đọc trạng thái đơn và số tiền sau hoàn.

## Request

`X-API-Key`, scope `orders:read`. Path `id` là MMO order ID.

## Validation

UUID hợp lệ. Đơn API thuộc account; còn lại `404 NOT_FOUND`.

## Response

`200` với `{ orderId, orderNumber, externalOrderRef, inventoryItemId, productName, variantName, apiKeyId, status, paymentStatus, totalAmount, refundedAmount, currency, paidAt, deliveredAt }`.

## Ràng buộc nghiệp vụ

Key cùng owner và scope đọc được đơn API lịch sử, kể cả khi key tạo đơn đã thu hồi.

## Idempotency

Read-only.

## Transaction & concurrency

Đọc trạng thái hiện hành của order và snapshot.

## Dữ liệu nhạy cảm

Không có payload bàn giao, key secret hoặc hash.

## Audit

Access log theo account, key và order ID.
