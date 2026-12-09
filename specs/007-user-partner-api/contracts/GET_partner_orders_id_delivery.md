# GET /api/v1/partner/orders/{id}/delivery

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/orders/{id}/delivery`

## Mô tả

Bàn giao tài khoản đã mua cho backend đối tác.

## Request

`X-API-Key`, scope `orders:delivery`. Path `id` là MMO order ID.

## Validation

UUID hợp lệ. Đơn API thuộc account; còn lại `404 NOT_FOUND`.

## Response

`200` với `{ orderId, deliveryPayload }` theo định dạng payload TikTok hiện hành. `409 DELIVERY_NOT_AVAILABLE` nếu đơn thuộc owner và trạng thái chưa cho giao.

## Ràng buộc nghiệp vụ

Chỉ bàn giao sau commit của đơn đã thanh toán/giao. Đơn hoàn một phần áp dụng ràng buộc Commerce. Hoàn toàn phần chặn lần đọc sau. Key mới có scope và cùng owner đọc được đơn cũ.

## Idempotency

Đọc lặp không trừ ví và không xuất kho mới.

## Transaction & concurrency

Đọc trạng thái hiện hành nhất quán với inventory đã gán, rồi giải mã từ kho.

## Dữ liệu nhạy cảm

`Cache-Control: no-store`. Không log response, không lưu payload trong idempotency, audit hoặc cache.

## Audit

Ghi lần đọc thành công theo account, key ID, order ID và thời gian.
