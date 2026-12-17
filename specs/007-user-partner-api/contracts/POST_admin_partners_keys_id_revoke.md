# POST /api/v1/admin/partners/keys/{id}/revoke

Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/admin/partners/keys/{id}/revoke`

## Mô tả

Admin thu hồi khẩn cấp một `PartnerApiKey` của đối tác.

## Request

JWT `ADMIN`. Path `id` (UUID của API key). Body JSON tùy chọn: `{ reason?: string }`.

## Validation

`id` UUID hợp lệ; `reason` tối đa 300 ký tự nếu có.

## Response

`200` `createApiResponse({ key })`. Trả `404 KEY_NOT_FOUND` nếu không tìm thấy key.

## Ràng buộc nghiệp vụ

Nếu key đã thu hồi trước đó, vẫn trả thông tin key với `revokedAt` hiện tại (hoặc giữ nguyên trạng thái đã thu hồi). Ngay khi `revokedAt` được ghi, key bị chặn vĩnh viễn ở mọi endpoint `/api/v1/partner/*`.

## Idempotency

An toàn khi gọi lại trên key đã thu hồi (không phát sinh tác dụng phụ trùng lặp).

## Transaction & concurrency

Chạy trong transaction khóa dòng `PartnerApiKey` (`pessimistic_write`), cập nhật `revokedAt`, `revokedBy`, ghi `AdminAuditLog`.

## Dữ liệu nhạy cảm

Không trả `keyHash` hay plaintext secret.

## Audit

Ghi `AdminAuditLog` (`action = 'PARTNER_KEY_ADMIN_REVOKE'`, `targetType = 'PARTNER_API_KEY'`, `targetId = id`, kèm `reason`).
