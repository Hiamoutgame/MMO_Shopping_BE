# GET /api/v1/me/api-keys

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/api-keys`

## Mô tả

Liệt kê key của account đang đăng nhập.

## Request

JWT USER. Query `status?`, `page?`, `pageSize?`.

## Validation

`status` là `ACTIVE` hoặc `REVOKED`. Phân trang theo quy ước chung.

## Response

`200`, danh sách phân trang. Mỗi dòng có `id, name, prefix, scopes, status, createdAt, revokedAt, lastUsedAt`. Sắp xếp mới trước, thêm `id` làm thứ tự phụ.

## Ràng buộc nghiệp vụ

Danh sách chỉ theo account trong phiên và gồm key đã thu hồi khi không chọn trạng thái.

## Idempotency

Read-only.

## Transaction & concurrency

Một truy vấn đọc nhất quán cho dữ liệu/phân trang.

## Dữ liệu nhạy cảm

Không có raw key hoặc hash.

## Audit

Access log chỉ chứa account và request ID.
