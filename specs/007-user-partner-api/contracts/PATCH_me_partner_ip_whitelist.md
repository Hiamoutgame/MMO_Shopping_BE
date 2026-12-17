# PATCH /api/v1/me/partner/ip-whitelist

Xem [quy ước chung](README.md).

## Endpoint

`PATCH /api/v1/me/partner/ip-whitelist`

## Mô tả

Người dùng đã được cấp quyền Partner API cập nhật danh sách IP whitelist tùy chọn (rỗng = cho phép mọi IP).

## Request

JWT `USER`. Body JSON: `{ ipWhitelist: string[] }`.

## Validation

`ipWhitelist` là mảng tối đa 50 chuỗi; mỗi phần tử là IPv4 (`1.2.3.4`), IPv6 (`2001:db8::1`), hoặc CIDR IPv4 (`10.0.0.0/24`) hợp lệ.

## Response

`200` `createApiResponse({ enabled, allowedScopes, rateLimitPerMinute, maxActiveKeys, ipWhitelist })`. Nếu user chưa bật quyền Partner (`enabled !== true`), trả `403 PARTNER_ACCESS_DISABLED`.

## Ràng buộc nghiệp vụ

Danh sách mới có hiệu lực ngay với mọi request kế tiếp dùng `X-API-Key` của tài khoản. Mảng rỗng (`[]`) nghĩa là tắt giới hạn IP.

## Idempotency

Lũy đẳng theo giá trị `ipWhitelist` truyền lên.

## Transaction & concurrency

Khóa dòng `PartnerAccess` của `accountId` (`pessimistic_write`), kiểm tra `enabled === true`, lưu danh sách đã chuẩn hóa (trim + dedup).

## Dữ liệu nhạy cảm

Không trả `keyHash` hay secret.

## Audit

Cập nhật trực tiếp `partner_accesses.ip_whitelist` (không ghi `AdminAuditLog` vì hành động do USER thực hiện).
