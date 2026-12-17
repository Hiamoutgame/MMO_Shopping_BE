# DELETE /api/v1/me/api-keys/{id}

Xem [quy ước chung](README.md).

## Endpoint

`DELETE /api/v1/me/api-keys/{id}`

## Mô tả

User tự thu hồi vĩnh viễn một `PartnerApiKey` của chính mình.

## Request

JWT `USER`. Path `id` (UUID key).

## Validation

`id` UUID hợp lệ.

## Response

`200` `createApiResponse({ revoked: true, keyId })`. Trả `404 KEY_NOT_FOUND` nếu không tồn tại hoặc thuộc tài khoản khác.

## Ràng buộc nghiệp vụ

Nếu key đã thu hồi sẵn, trả `revokedAt` hiện có. Ngay khi commit, mọi request dùng key đó trả `401`.

## Idempotency

An toàn khi gọi lại (`DELETE` mang tính idempotent với kết quả cuối cùng là key bị thu hồi).

## Transaction & concurrency

Khóa dòng key (`pessimistic_write`) trong transaction để cập nhật `revokedAt`, `revokedBy = accountId`.

## Dữ liệu nhạy cảm

Không trả secret hoặc `keyHash`.

## Audit

Lưu `revokedAt` và `revokedBy` trên `partner_api_keys`.
