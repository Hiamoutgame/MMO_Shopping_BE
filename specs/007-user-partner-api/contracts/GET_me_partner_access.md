# GET /api/v1/me/partner/access

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/me/partner/access`

## Mô tả

Lấy trạng thái quyền Partner API V1 của tài khoản đang đăng nhập (`allowedScopes`, `rateLimitPerMinute`, `maxActiveKeys`, `ipWhitelist`, `enabled`).

## Request

JWT `USER` (`Authorization: Bearer <token>`). Không có tham số.

## Validation

Yêu cầu phiên JWT hợp lệ (`JwtAuthGuard`).

## Response

`200` `createApiResponse({ enabled, allowedScopes, rateLimitPerMinute, maxActiveKeys, activeKeyCount, ipWhitelist, grantedAt, revokedAt })`. Nếu chưa từng được Admin cấp quyền, trả `{ enabled: false, allowedScopes: [], rateLimitPerMinute: 0, maxActiveKeys: 0, activeKeyCount: 0, ipWhitelist: [], grantedAt: null, revokedAt: null }`.

## Ràng buộc nghiệp vụ

Portal `/account/api` gọi endpoint này trước để hiển thị trạng thái cấp quyền của Admin cho user.

## Idempotency

Read-only.

## Transaction & concurrency

Đọc bảng `partner_accesses` và đếm số key đang hoạt động theo `accountId`.

## Dữ liệu nhạy cảm

Không trả `keyHash` hay plaintext secret; không lộ `note` nội bộ admin.

## Audit

Read-only.
