# GET /api/v1/partner/inventory

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/inventory`

## Mô tả

Đối tác xem danh sách tài khoản TikTok đang ở trạng thái `AVAILABLE` với thông tin công khai và giá bán hiện hành trên shop để chọn mua.

## Request

Header `X-API-Key` hợp lệ, scope `inventory:read`. Query: `productId?` (UUID, lọc theo Kho), `page?` (mặc định 1), `pageSize?` (mặc định 20, tối đa 100).

## Validation

`productId` là UUID hợp lệ nếu truyền; `page >= 1`, `1 <= pageSize <= 100`.

## Response

`200` `createApiResponse({ items, total, page, pageSize, totalPages })`. Mỗi item: `{ id, productId, productName, productSlug, price, currency, warrantyDurationDays, publicMetadata, previewImages, createdAt }`.

## Ràng buộc nghiệp vụ

Chỉ trả `InventoryItem.status = 'AVAILABLE'`, Kho `ACTIVE` (`!slug.startsWith('buff-')`) và `price > 0`. `price` là đúng giá đang bán của tài khoản trên shop (`InventoryItem.price`). Không còn `productVariantId`, `variantId`, `variantName`, `sku`.

## Idempotency

Read-only.

## Transaction & concurrency

Truy vấn đọc sắp xếp `createdAt ASC, id ASC`. Tính khả dụng thực tế được chốt bằng khóa bi quan tại bước `POST /api/v1/partner/orders`.

## Dữ liệu nhạy cảm

Allowlist nghiêm ngặt: **tuyệt đối không trả `encryptedPayload` hoặc `costPrice`** (`BIZ-09`, `BIZ-TIKTOK-02`).

## Audit

Ghi `partner_request_logs` (không chứa header `X-API-Key` hay body).
