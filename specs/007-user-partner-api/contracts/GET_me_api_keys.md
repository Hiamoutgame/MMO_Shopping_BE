# GET /api/v1/me/api-keys

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/api-keys`

## Mô tả

Lấy danh sách API Key Partner của chính user đang đăng nhập (bao gồm trạng thái, scope, `expiresAt`, `lastUsedAt`, `rotatedFromKeyId`).

## Request

JWT `USER`. Không có tham số.

## Validation

Yêu cầu phiên JWT hợp lệ (`JwtAuthGuard`).

## Response

`200` `createApiResponse({ items })`. Mỗi item: `{ id, name, keyPrefix, scopes, effectiveScopes, isActive, status, lastUsedAt, expiresAt, revokedAt, revokeReason, rotatedFromKeyId, createdAt, updatedAt }`.

## Ràng buộc nghiệp vụ

Chỉ trả key thuộc `req.user.id`. `effectiveScopes` là giao giữa `key.scopes` và `partner_accesses.allowedScopes` hiện tại.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc sắp xếp `createdAt DESC, id DESC`.

## Dữ liệu nhạy cảm

Không bao giờ trả lại `apiKey` plaintext hay `keyHash`. Chỉ hiển thị `keyPrefix`.

## Audit

Read-only.
