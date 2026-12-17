# GET /api/v1/admin/partners/report

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/admin/partners/report`

## Mô tả

Báo cáo tổng hợp đơn hàng và doanh thu ví thu được qua Partner API V1 cho Admin đối soát (không có retail sync).

## Request

JWT `ADMIN`. Query: `from?` (ISO 8601), `to?` (ISO 8601), `accountId?` (UUID).

## Validation

`from <= to` nếu cùng truyền; `accountId` UUID hợp lệ.

## Response

`200` `createApiResponse({ totalOrders, grossAmount, refundedAmount, netAmount, currency, byPartner })`. Mỗi phần tử trong `byPartner`: `{ accountId, email, name, totalOrders, grossAmount, refundedAmount, netAmount }`.

## Ràng buộc nghiệp vụ

Chỉ tính các đơn `orders.partner_api_key_id IS NOT NULL` và `paymentStatus IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')`. Mọi số tiền dùng decimal string `numeric(19,4)`, `currency = 'VND'`. Đã loại bỏ hoàn toàn `retail sync` (`partner_retail_sales`).

## Idempotency

Read-only.

## Transaction & concurrency

Tổng hợp SQL trên `orders` (và kiểm đối chiếu `wallet_transactions` theo `order_id`), giữ snapshot nhất quán giữa `summary` và danh sách phân trang.

## Dữ liệu nhạy cảm

Không trả `keyHash`, plaintext key hay `encryptedPayload` / `deliveryPayload`.

## Audit

Read-only.
