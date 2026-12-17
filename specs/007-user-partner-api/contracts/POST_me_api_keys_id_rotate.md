# POST /api/v1/me/api-keys/{id}/rotate

Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/me/api-keys/{id}/rotate`

## Mô tả

Xoay vòng (rotate) một `PartnerApiKey` đang hoạt động: thu hồi key cũ (`revokedAt = now()`) và phát hành key mới trong cùng một transaction.

## Request

JWT `USER`. Path `id` (UUID key cần rotate). Body JSON tùy chọn: `{ name?: string, expiresAt?: string | null }`.

## Validation

`id` là UUID hợp lệ. Nếu truyền `expiresAt` khác null, phải ở tương lai; nếu không truyền, kế thừa `expiresAt` (hoặc không hết hạn) nếu vẫn ở tương lai.

## Response

`201` với header `Cache-Control: no-store` và body `createApiResponse({ revokedKeyId, key: { id, name, keyPrefix, scopes, status, expiresAt, rotatedFromKeyId, createdAt }, apiKey: "mmo_live_..." })`. Trả `404 NOT_FOUND` nếu key không tồn tại hoặc không thuộc `req.user.id`; `409 KEY_NOT_ROTATABLE` nếu key đã thu hồi hoặc đã hết hạn; `403 PARTNER_ACCESS_DISABLED` nếu quyền đối tác đang tắt.

## Ràng buộc nghiệp vụ

Key mới giữ tập giao hợp lệ giữa scopes của key cũ và `allowedScopes` hiện tại của `partner_accesses`, và gắn `rotatedFromKeyId = oldKey.id`.

## Idempotency

Không lũy đẳng — lần đầu rotate đã đặt `revokedAt` cho key cũ, lần gọi lại sẽ trả `409 KEY_NOT_ROTATABLE`.

## Transaction & concurrency

Khóa `PartnerAccess` và `PartnerApiKey` (`pessimistic_write`) trong 1 ACID transaction: đánh dấu `oldKey.revokedAt = now()`, chèn `newKey` với SHA-256 `keyHash` mới.

## Dữ liệu nhạy cảm

`apiKey` mới chỉ xuất hiện duy nhất 1 lần trong response này kèm `Cache-Control: no-store`. Không lưu hay log plaintext.

## Audit

Lưu vết `rotatedFromKeyId` trên `partner_api_keys` và `revokedAt`/`revokedBy` trên key cũ.
