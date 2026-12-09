# GET /api/v1/me/partner/report

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/partner/report`

## Mô tả

Đọc số liệu và danh sách đơn API trên dashboard USER.

## Request

JWT USER. Query theo báo cáo USER trong [quy ước chung](README.md).

## Validation

Khoảng ngày và phân trang hợp lệ. Key phải thuộc account hiện tại hoặc trả `404 NOT_FOUND`.

## Response

`200`, schema báo cáo USER theo [quy ước chung](README.md).

## Ràng buộc nghiệp vụ

Account lấy từ phiên. Hiện số nhập, đã bán, phí nhập, chênh lệch và độ phủ dữ liệu bán lẻ.

## Idempotency

Read-only.

## Transaction & concurrency

Tổng hợp ledger theo order và dùng snapshot đọc nhất quán cho tổng số và trang dữ liệu.

## Dữ liệu nhạy cảm

Không trả secret, payload hoặc dữ liệu của user khác.

## Audit

Access log theo account và request ID.
