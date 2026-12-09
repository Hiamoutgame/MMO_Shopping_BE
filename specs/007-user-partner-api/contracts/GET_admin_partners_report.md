# GET /api/v1/admin/partners/report

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/admin/partners/report`

## Mô tả

Đọc doanh thu theo key, đơn và tiền nạp theo user để đối soát.

## Request

JWT ADMIN. Query theo báo cáo ADMIN trong [quy ước chung](README.md).

## Validation

`view`, ngày, UUID và phân trang hợp lệ. `view=deposits` yêu cầu `accountId`. `keyId` dùng khi xem key/đơn và có `accountId` khớp.

## Response

`200`, schema báo cáo ADMIN theo [quy ước chung](README.md).

## Ràng buộc nghiệp vụ

Key đã revoke hoặc không có đơn vẫn có dòng. Khoản nạp xác nhận theo account và dùng mốc `completedAt`. Đơn dùng `paidAt`. Không quyền đổi key hoặc điều chỉnh ví qua API này.

## Idempotency

Read-only.

## Transaction & concurrency

Tổng hợp debit/refund theo order trước khi join. Tổng hợp khoản nạp theo payment ID. Giữ cùng snapshot giữa totals và phân trang.

## Dữ liệu nhạy cảm

Không trả secret, hash, delivery payload, số bán lẻ của user hoặc dữ liệu ngân hàng thô.

## Audit

Access log theo admin ID, phạm vi account và request ID.
