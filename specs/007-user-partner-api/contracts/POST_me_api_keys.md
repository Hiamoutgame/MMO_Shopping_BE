# POST /api/v1/me/api-keys

Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/me/api-keys`

## Mô tả

Tạo mới một `PartnerApiKey` cho `USER` đã được Admin bật quyền đối tác. Chuỗi plaintext API key chỉ được trả **một lần duy nhất**.

## Request

JWT `USER`. Body JSON: `{ name: string, scopes: ("products:read"|"inventory:read"|"orders:read"|"orders:write")[], expiresAt?: string }`.

## Validation

`name` dài 2–100 ký tự. `scopes` ít nhất 1 phần tử, chỉ gồm 4 scope hợp lệ và **phải là tập con của `partner_accesses.allowedScopes`**. Nếu có `expiresAt`, phải là ISO 8601 hợp lệ và nằm ở tương lai (`> now()`).

## Response

`201` với header `Cache-Control: no-store` và body `createApiResponse({ key: { id, name, keyPrefix, scopes, effectiveScopes, status, expiresAt, createdAt }, apiKey: "mmo_live_..." })`. Trả `403 PARTNER_ACCESS_DISABLED` nếu chưa bật quyền; `403 SCOPE_NOT_ALLOWED` nếu xin vượt `allowedScopes`; `409 MAX_ACTIVE_KEYS_REACHED` nếu vượt `maxActiveKeys`.

## Ràng buộc nghiệp vụ

Sinh 32 byte ngẫu nhiên (`crypto.randomBytes(32).toString('base64url')`), tiền tố `mmo_live_`, lưu `keyPrefix` (16 ký tự đầu) và SHA-256 `keyHash`.

## Idempotency

Mỗi lần gọi hợp lệ tạo 1 key mới riêng biệt (trong hạn mức `maxActiveKeys`).

## Transaction & concurrency

Khóa `PartnerAccess` (`pessimistic_write`) trong transaction để kiểm tra đồng thời `enabled === true`, `allowedScopes` và đếm số key active `< maxActiveKeys` trước khi chèn.

## Dữ liệu nhạy cảm

`apiKey` chỉ trả 1 lần trong response tạo key kèm `Cache-Control: no-store`. Không lưu plaintext trong DB hoặc log (`redactSecrets` che `plainKey`/`apiKey`/`rawKey`).

## Audit

Ghi nhận `createdAt`, `accountId`, `keyPrefix` trong bảng `partner_api_keys` (không dùng `AdminAuditLog` vì user thao tác).
