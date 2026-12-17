# GET /api/v1/admin/partners

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/admin/partners`

## Mô tả

Lấy danh sách tài khoản đối tác kèm trạng thái quyền (`partner_accesses`), các scope được cấp, giới hạn rate limit, số lượng API key đang hoạt động và IP whitelist.

## Request

JWT `ADMIN` (`Authorization: Bearer <token>`). Query: `search?`, `enabled?` (`true`/`false`), `page?` (mặc định 1), `pageSize?` (mặc định 20, tối đa 100).

## Validation

`page >= 1`, `1 <= pageSize <= 100`, `enabled` boolean hợp lệ nếu truyền, `search` tối đa 120 ký tự.

## Response

`200` dạng `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi phần tử gồm: `{ id, accountId, account: { id, email, name, status }, enabled, allowedScopes, rateLimitPerMinute, maxActiveKeys, ipWhitelist, activeKeyCount, note, grantedByAccountId, grantedAt, revokedAt, createdAt, updatedAt }`.

## Ràng buộc nghiệp vụ

Chỉ `ADMIN` được truy cập. Trả đầy đủ danh sách đối tác đã từng được cấp/cấu hình quyền (`partner_accesses`), sắp xếp `updatedAt DESC, accountId ASC`.

## Idempotency

Read-only, an toàn khi gọi lại nhiều lần.

## Transaction & concurrency

Truy vấn đọc nhất quán kết hợp đếm số key đang hoạt động (`revokedAt IS NULL AND (expiresAt IS NULL OR expiresAt > NOW())`).

## Dữ liệu nhạy cảm

Không bao giờ trả `passwordHash`, `keyHash`, chuỗi plaintext API key hoặc `encryptedPayload`.

## Audit

Read-only, log HTTP qua `LoggingInterceptor` không chứa token/key.
