# PUT /api/v1/partner/orders/{id}/retail-sale

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`PUT /api/v1/partner/orders/{id}/retail-sale`

## Mô tả

Đồng bộ snapshot bán lẻ do hệ thống đối tác ghi nhận.

## Request

`X-API-Key`, scope `sales:write`. Path MMO order ID. JSON `{ revision, retailStatus, retailReceived, retailRefunded }`.

## Validation

UUID hợp lệ. `revision` nguyên dương, không vượt 2.147.483.647. Trạng thái `OPEN`, `SOLD` hoặc `RETURNED`. VND dạng decimal string không âm, hoàn ≤ đã thu. `SOLD` có số thu sau hoàn dương.

## Response

`200` với `{ orderId, revision, retailStatus, retailReceived, retailRefunded, updatedAt }`. `404 NOT_FOUND` ngoài ownership. `409 RETAIL_REVISION_CONFLICT` khi bản cũ hoặc cùng revision khác nội dung.

## Ràng buộc nghiệp vụ

Dữ liệu do đối tác báo cáo và chỉ áp dụng cho đơn API thuộc account. Có thể cập nhật sau khi shop hoàn tiền để đối soát bán lẻ. Không làm phát sinh thao tác tiền hoặc kho của shop.

## Idempotency

Cùng revision và giá trị chuẩn hóa hiện hành trả bản ghi hiện hành. Revision cao hơn áp dụng thay thế; bản thấp hơn bị từ chối.

## Transaction & concurrency

Xác thực lại account/key trong transaction, khóa row order trước khi so sánh revision và ghi snapshot, kể cả lần tạo đầu.

## Dữ liệu nhạy cảm

Không thu thập tên, email, tài khoản thanh toán hoặc credentials của người mua cuối.

## Audit

Audit chỉ ghi account, key ID, order ID, revision và kết quả.
