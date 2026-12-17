# PUT /api/v1/admin/partners/{accountId}/access

Xem [quy ước chung](README.md).

## Endpoint

`PUT /api/v1/admin/partners/{accountId}/access`

## Mô tả

Admin cấp mới hoặc cập nhật quyền đối tác (`partner_accesses`) và tập `allowedScopes` cho một tài khoản `USER`.

## Request

JWT `ADMIN`. Path `accountId` (UUID). Body JSON:
`{ enabled: boolean, allowedScopes: ("products:read"|"inventory:read"|"orders:read"|"orders:write")[], rateLimitPerMinute?: number, maxActiveKeys?: number, ipWhitelist?: string[], note?: string }`.

## Validation

`accountId` là UUID hợp lệ. `allowedScopes` không trùng và chỉ thuộc 4 scope chuẩn (`products:read`, `inventory:read`, `orders:read`, `orders:write`). Nếu `enabled = true`, khuyến nghị cấp ít nhất 1 scope (`allowedScopes` có độ dài >= 1 nếu bật quyền). `1 <= rateLimitPerMinute <= 6000` (mặc định 60). `1 <= maxActiveKeys <= 20` (mặc định 3). Mỗi phần tử trong `ipWhitelist` phải là IPv4, IPv6 hoặc CIDR hợp lệ. `note` tối đa 500 ký tự.

## Response

`200` `createApiResponse(partnerAccessDto)`. Trả `404 ACCOUNT_NOT_FOUND` nếu không tồn tại account; `400 NON_USER_PARTNER_NOT_ALLOWED` nếu tài khoản không có vai trò `USER` (hoặc không hợp lệ làm đối tác).

## Ràng buộc nghiệp vụ

Chỉ `USER` được cấp quyền mới có thể tạo key và gọi Partner API V1. Khi `enabled` chuyển từ `true` sang `false`, gán `revokedAt = now()` và toàn bộ key của account bị chặn ngay ở `PartnerApiKeyGuard`. Khi bật lại (`enabled = true`), đặt `revokedAt = null`, `grantedBy = adminId`, `grantedAt = now()`.

## Idempotency

Thao tác `PUT` mang tính lũy đẳng theo trạng thái đích `partner_accesses` của `accountId`.

## Transaction & concurrency

Thực hiện trong transaction với khóa bi quan trên `Account` và `PartnerAccess` trước khi lưu `partner_accesses` và `AdminAuditLog`.

## Dữ liệu nhạy cảm

Không trả `passwordHash`, `keyHash` hay plaintext API key.

## Audit

Ghi `AdminAuditLog` qua `AuditService.log` với `action = 'PARTNER_ACCESS_UPSERT'`, `targetType = 'PARTNER_ACCESS'`, `targetId = accountId`, ghi nhận `enabled`, `allowedScopes`, `rateLimitPerMinute`, `maxActiveKeys`, `ipWhitelist`.
