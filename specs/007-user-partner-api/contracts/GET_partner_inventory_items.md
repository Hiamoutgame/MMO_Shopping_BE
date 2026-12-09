# GET /api/v1/partner/inventory-items

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/inventory-items`

## Mô tả

Lấy danh sách tài khoản TikTok có thể nhập.

## Request

`X-API-Key`, scope `catalog:read`. Query `productId?`, `variantId?`, `page?`, `pageSize?`.

## Validation

UUID nếu có. Phân trang theo quy ước chung.

## Response

`200`, danh sách phân trang có `inventoryItemId, productId, variantId, productName, variantName, unitPrice, currency, previewImages, publicMetadata`.

## Ràng buộc nghiệp vụ

Chỉ trả hàng AVAILABLE của product/variant đang bán, nằm trong cấu hình B2B và có giá variant dương. Giá là giá variant hiện hành. Kết quả phản ánh thời điểm đọc, không giữ kho.

## Idempotency

Read-only.

## Transaction & concurrency

Stable sort theo ID, checkout kiểm lại giá và kho trong transaction.

## Dữ liệu nhạy cảm

DTO chỉ trả các trường metadata công khai đã duyệt. Không trả credentials, metadata nội bộ hoặc giá vốn.

## Audit

Access log theo key ID, account và request ID.
