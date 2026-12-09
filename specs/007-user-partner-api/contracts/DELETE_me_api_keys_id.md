# DELETE /api/v1/me/api-keys/{id}

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`DELETE /api/v1/me/api-keys/{id}`

## Mô tả

Thu hồi key đang dùng.

## Request

JWT USER. Path `id` là API key ID.

## Validation

UUID hợp lệ. `404 NOT_FOUND` khi không thuộc account hoặc không tồn tại.

## Response

`200` với `{ id, status, revokedAt }`.

## Ràng buộc nghiệp vụ

Đặt trạng thái `REVOKED` vĩnh viễn, giữ lịch sử đơn. Lần xác thực bắt đầu sau commit nhận `401` qua key cũ.

## Idempotency

Thu hồi lại trả mốc revoke cũ.

## Transaction & concurrency

Khóa account rồi key. Chỉ ghi timestamp và audit lần đầu.

## Dữ liệu nhạy cảm

Không trả secret hoặc hash.

## Audit

`API_KEY_REVOKED` với account, key ID và mốc thời gian.
