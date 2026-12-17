# GET /api/v1/partner/products

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/products`

## Mô tả

Đối tác duyệt danh sách sản phẩm TikTok đang bán (`ACTIVE`, loại trừ `buff-*`) kèm giá thấp nhất trong các tài khoản đang bán, thời hạn bảo hành của Kho và số tài khoản sẵn sàng bán. Không còn danh sách biến thể (spec 008).

## Request

Header `X-API-Key` hợp lệ, scope `products:read`. Query: `search?`, `page?` (mặc định 1), `pageSize?` (mặc định 20, tối đa 100).

## Validation

`search` tối đa 120 ký tự; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi sản phẩm: `{ id, name, slug, description, images, warrantyDurationDays, currency, minPrice, availableCount }`. `minPrice` là decimal string, giá thấp nhất của tài khoản đang bán.

## Ràng buộc nghiệp vụ

Chỉ trả sản phẩm `status = 'ACTIVE'` và `!slug.startsWith('buff-')` và có ít nhất một tài khoản đang bán (`AVAILABLE`, `price > 0`); Kho hết hàng không xuất hiện. Không dùng bảng giá riêng cho đối tác.

## Idempotency

Read-only.

## Transaction & concurrency

Đọc kết hợp đếm số `InventoryItem` có `status = 'AVAILABLE'` theo từng `productId`; `minPrice` là giá thấp nhất của các tài khoản đó.

## Dữ liệu nhạy cảm

Tuyệt đối không trả `costPrice`, `encryptedPayload` hay ghi header `X-API-Key` vào `partner_request_logs`.

## Audit

Ghi `partner_request_logs` (accountId, apiKeyId, method, path, statusCode, ipAddress, durationMs, errorCode).
