# GET /api/v1/partner/report

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/report`

## Mô tả

Đọc số bán và chênh lệch từ backend đối tác, hoặc tìm lại mã đơn MMO.

## Request

`X-API-Key`, scope `reports:read`. Query theo báo cáo USER trong [quy ước chung](README.md).

## Validation

Khoảng ngày và phân trang hợp lệ. Key lọc phải thuộc account hiện tại hoặc trả `404 NOT_FOUND`.

## Response

`200`, schema báo cáo USER theo [quy ước chung](README.md).

## Ràng buộc nghiệp vụ

Key có scope báo cáo đọc được dữ liệu B2B của cả account. `keyId` giúp lọc nguồn tạo đơn. Thông tin bán lẻ được ghi theo snapshot do đối tác gửi.

## Idempotency

Read-only.

## Transaction & concurrency

Dùng chung phép tổng hợp và snapshot đọc của báo cáo dashboard USER.

## Dữ liệu nhạy cảm

Không trả secret, payload hoặc dữ liệu của user khác.

## Audit

Access log theo account, key ID và request ID.
