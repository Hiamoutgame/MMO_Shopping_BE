# GET /api/v1/admin/partners/keys

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/admin/partners/keys`

## Mô tả

Admin giám sát toàn bộ `PartnerApiKey` của các đối tác kèm trạng thái (`ACTIVE` / `REVOKED` / `EXPIRED`), scopes, `expiresAt`, `lastUsedAt` và liên kết `rotatedFromKeyId`.

## Request

JWT `ADMIN`. Query: `accountId?` (UUID), `isActive?` (`true` | `false`), `page?`, `pageSize?`.

## Validation

`accountId` UUID nếu có, `isActive` boolean hợp lệ nếu truyền, `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ id, accountId, account?: { id, email, name, status }, name, keyPrefix, scopes, isActive, status, lastUsedAt, expiresAt, revokedAt, revokedByAccountId, revokeReason, rotatedFromKeyId, createdAt, updatedAt }`.

## Ràng buộc nghiệp vụ

Hiển thị cả key đang hoạt động, hết hạn và đã thu hồi. Trạng thái tính động theo `revokedAt` -> `REVOKED`, `expiresAt <= now` -> `EXPIRED`, ngược lại `ACTIVE`.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc phân trang ổn định theo `createdAt DESC, id DESC`.

## Dữ liệu nhạy cảm

Tuyệt đối không trả `keyHash` hoặc plaintext key (chỉ trả `keyPrefix` dạng `mmo_live_xxxxxxx`).

## Audit

Read-only.
