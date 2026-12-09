# POST /api/v1/me/api-keys

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/me/api-keys`

## Mô tả

USER tự cấp key.

## Request

JWT USER. JSON `{ name, scopes }`.

## Validation

Tên trim từ 1 đến 80 ký tự. `scopes` là tập không rỗng thuộc danh sách cho phép, không trùng.

## Response

`201` với `{ key, secret }`. `key` chứa `id, name, prefix, scopes, status, createdAt, revokedAt, lastUsedAt`. `409 API_KEY_QUOTA_EXCEEDED` khi đủ slot. `429 RATE_LIMITED` kèm `Retry-After` khi vượt giới hạn giờ.

## Ràng buộc nghiệp vụ

Chủ phiên là chủ key. Tối đa mặc định 5 key hoạt động và 5 lần cấp thành công trong một giờ, kể cả key đã thu hồi.

## Idempotency

Mỗi POST thành công cấp một key. Sau timeout, tra danh sách và thu hồi key chưa sao chép trước khi cấp lại.

## Transaction & concurrency

Khóa dòng account, kiểm lại account và quota, ghi key cùng audit.

## Dữ liệu nhạy cảm

Raw secret chỉ trả một lần qua HTTPS với `Cache-Control: no-store`. DB giữ hash. Logger không ghi secret hoặc hash.

## Audit

`API_KEY_CREATED` với account, key ID, scopes và mốc thời gian.
