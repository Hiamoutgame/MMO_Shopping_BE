# GET /api/v1/me/partner/logs

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/partner/logs`

## Mô tả

User xem nhật ký request gọi `/api/v1/partner/*` bằng các API key thuộc tài khoản của mình.

## Request

JWT `USER`. Query: `apiKeyId?` (UUID), `statusCode?`, `from?` (ISO 8601), `to?` (ISO 8601), `page?`, `pageSize?`.

## Validation

`apiKeyId` UUID hợp lệ; `statusCode` 100–599; `from`/`to` ISO 8601; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ id, apiKeyId, keyPrefix, method, path, statusCode, errorCode, ipAddress, userAgent, durationMs, createdAt }`.

## Ràng buộc nghiệp vụ

Chỉ trả log có `accountId = req.user.id`. Sắp xếp `createdAt DESC, id DESC`.

## Idempotency

Read-only.

## Transaction & concurrency

Đọc chỉ mục `(account_id, created_at DESC)`.

## Dữ liệu nhạy cảm

Không chứa `X-API-Key`, body hoặc payload giao hàng.

## Audit

Read-only.
