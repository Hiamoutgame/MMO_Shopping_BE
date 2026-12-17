# GET /api/v1/admin/partners/logs

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/admin/partners/logs`

## Mô tả

Admin tra cứu nhật ký gọi Partner API V1 (`partner_request_logs`) để giám sát lỗi, rate limit và lưu lượng theo đối tác/key.

## Request

JWT `ADMIN`. Query: `accountId?`, `apiKeyId?`, `statusCode?`, `from?`, `to?`, `page?`, `pageSize?`.

## Validation

`accountId`/`apiKeyId` UUID hợp lệ; `statusCode` từ 100 đến 599; `from`/`to` ISO 8601; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ id, accountId, account?: { id, email, name }, apiKeyId, keyPrefix, method, path, statusCode, errorCode, ipAddress, userAgent, durationMs, createdAt }`.

## Ràng buộc nghiệp vụ

Sắp xếp mới nhất trước (`createdAt DESC, id DESC`). Không bao gồm endpoint tài liệu công khai `/api/v1/partner/docs`.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc chỉ mục `(account_id, created_at)`, `(api_key_id, created_at)`, `(created_at)`.

## Dữ liệu nhạy cảm

Bảng và response **tuyệt đối không lưu/trả** `X-API-Key`, authorization header, request body, `keyHash` hoặc `deliveryPayload`.

## Audit

Read-only.
