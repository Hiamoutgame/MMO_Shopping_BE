# Bỏ biến thể sản phẩm, bán từng tài khoản TikTok — 17/12/2026

Spec: [008-remove-product-variant](../../specs/008-remove-product-variant/spec.md). Hợp đồng mới: [GET /listings](../../specs/008-remove-product-variant/contracts/GET_listings.md), [GET /listings/:inventoryItemId](../../specs/008-remove-product-variant/contracts/GET_listings_id.md). Mô hình dữ liệu: [data-model.md](../../specs/008-remove-product-variant/data-model.md).

> **Trạng thái:** tài liệu và Spec Kit đã cập nhật. Code backend đang được triển khai theo `tasks.md` của spec 008; bản ghi này mô tả hợp đồng đích, chưa phải kết quả chạy thật. Kết quả build, test và migration sẽ ghi sau khi chạy (Hiến pháp VII).

## Quyết định

Chủ shop chốt ngày 17/12/2026 (thay câu "giá bán và bảo hành theo phân loại" của D1 trong kế hoạch K0–K5):

- Shop không bán theo biến thể hay gói. `ProductVariant` là di sản của mô hình bán hàng số theo lô (mua theo số lượng, hệ thống cấp hàng cũ nhất) và bị bỏ hoàn toàn.
- `Product` = Kho: tên, mô tả, ảnh chung, danh mục, trạng thái và `warrantyDurationDays` áp dụng cho mọi tài khoản trong Kho (`null` = không bảo hành).
- `InventoryItem` = một tài khoản TikTok, thuộc một Kho (`productId`) và có giá bán riêng (`price`), cộng giá vốn `costPrice` đã có.
- Giỏ hàng: mỗi dòng là một tài khoản (`inventoryItemId`), không có số lượng; thêm lại cùng tài khoản trả `200` với dòng hiện có.
- Checkout ví và QR khóa đúng các tài khoản khách đã chọn. Tài khoản không còn bán → `400 INVENTORY_NOT_AVAILABLE`, không trừ tiền, không cấp tài khoản khác thay thế.
- Partner chỉ mua theo `{ inventoryItemId, partnerReference? }`.
- Lưới công khai theo tài khoản: `GET /listings`.
- Phạm vi đợt này: docs, Spec Kit, backend. Frontend làm ở đợt thiết kế UI sau.

Quy tắc liên quan: REQ-02, BIZ-07, BIZ-08, BIZ-10, BIZ-11, BIZ-12, BIZ-34.

## Thay đổi

| Phần | Nội dung |
| --- | --- |
| DB | Migration mới `src/database/migrations/1796800300000-RemoveProductVariants.ts`: thêm `products.warranty_duration_days`, `inventory_items.product_id` và `price`, `order_items.product_id`; chuyển dữ liệu từ biến thể (giá sang từng tài khoản, bảo hành lớn nhất của các biến thể sang Kho); xóa toàn bộ `cart_items` cũ vì không suy ra được tài khoản cụ thể; thêm `cart_items.inventory_item_id` (unique `(cart_id, inventory_item_id)`), bỏ `quantity`; `order_items.variant_name` và `sku` cho phép `NULL`; xóa cột `product_variant_id` và bảng `product_variants`. `down` tạo lại cấu trúc cũ với một biến thể mặc định cho mỗi Kho. Không sửa migration cũ |
| Đơn cũ | Giữ nguyên tên, giá, số lượng, tổng tiền, hạn bảo hành đã chụp; tra được về Kho qua `order_items.product_id` |
| Tài liệu | Spec 001, 002, 004, 005, 007, mục lục API, quy tắc, nghiệp vụ, entities đã cập nhật. Tài liệu lịch sử (`history/`, `docs/note/`, `IMPLEMENTATION_REPORT.md`) giữ nguyên |

## Endpoint bị xóa

| Endpoint | Thay bằng |
| --- | --- |
| `POST /admin/products/:id/variants` | Giá nhập trên tài khoản (`POST /admin/inventory-items`), bảo hành trên Kho (`PATCH /admin/products/:id`) |
| `PATCH /admin/variants/:id` | như trên |
| `DELETE /admin/variants/:id` | như trên |
| `PATCH /cart/items/:id` | Không còn số lượng; xóa dòng bằng `DELETE /cart/items/:id` |
| `GET /products/:productId/inventory-items` (hợp đồng spec 004, chưa từng triển khai) | `GET /listings?productId=` |

## Endpoint mới

| Endpoint | Ghi chú |
| --- | --- |
| `GET /listings` | Lưới tài khoản đang bán: lọc `productId`, `categoryId`, `search`, `minPrice`, `maxPrice`, `sort`, phân trang. Chỉ trả thông tin công khai, không có payload, giá vốn, metadata nội bộ |
| `GET /listings/:inventoryItemId` | Chi tiết một tài khoản đang bán |

## Endpoint đổi hợp đồng

| Endpoint | Thay đổi |
| --- | --- |
| `POST /admin/products`, `PATCH /admin/products/:id` | Body thêm `warrantyDurationDays?`; response bỏ `variants`, thêm `warrantyDurationDays`, `availableCount` |
| `GET /admin/products`, `GET /admin/products/:id` | Bỏ `variants`; thêm `warrantyDurationDays`, `availableCount`, `inventoryCount` |
| `GET /products`, `GET /products/:id` | Bỏ `variants`; `minPrice` (`null` khi hết) và `totalAvailable` tính từ tài khoản đang bán; thêm `warrantyDurationDays`; filter giá áp lên giá tài khoản |
| `POST /admin/inventory-items` | Body `productId` (thay `productVariantId`), `price` bắt buộc |
| `PATCH /admin/inventory-items/:id` | Body `productId?`, `price?`; `409 CONFLICT` nếu tài khoản `RESERVED`/`SOLD` |
| `GET /admin/inventory-items`, `GET /admin/inventory-items/:id` | Query `productId`; response có `productId`, `price`, `product { id, name, slug }` |
| `POST /admin/inventory-items/import/preview`, `/import` | `productId` thay `productVariantId`; thêm `defaultPrice?`; mapping thêm đích `price`; dòng thiếu giá → lỗi dòng |
| `POST /cart/items` | Body `{ inventoryItemId }`; `201` dòng mới, `200` đã có; `400 INVENTORY_NOT_AVAILABLE` nếu không đang bán |
| `GET /cart` | Mỗi dòng: `id`, `inventoryItemId`, `price`, `isPurchasable`, `inventoryItem { previewImages, publicMetadata }`, `product { id, name, slug, imageUrl, warrantyDurationDays }`; bỏ `quantity`, `variant`, `availableQuantity` |
| `POST /checkout`, `POST /checkout/direct` | Request không đổi; lỗi `400 INVENTORY_NOT_AVAILABLE` khi một tài khoản không còn bán |
| `GET /orders/:id`, `GET /admin/orders/:id` | Dòng đơn có `productId`; `variantName`, `sku` có thể `null` |
| `POST /partner/orders` | Body `{ inventoryItemId, partnerReference? }`; bỏ `productVariantId`, `quantity` |
| `GET /partner/products` | Bỏ `variants`; thêm `minPrice`, `availableCount`, `warrantyDurationDays` |
| `GET /partner/inventory` | Query `productId`; mỗi tài khoản có `price`, `productId`, `productName`; bỏ `productVariantId`, `sku`, `variantName` |
| `PATCH /admin/warranty-claims/:id` | `FULFILLED` yêu cầu tài khoản thay thế cùng Kho với dòng đơn, khác Kho → `409 CONFLICT` |

## Ảnh hưởng frontend

Frontend chưa được sửa trong đợt này. Cho đến khi đợt thiết kế UI sau hoàn tất, FE vẫn gọi các API biến thể cũ (`/admin/products/:id/variants`, `/admin/variants/:id`, `PATCH /cart/items/:id`) và đọc `variants[]`, `quantity`, `variantId`; các lời gọi này sẽ lỗi khi BE mới được triển khai.

Việc FE cần làm ở đợt UI:

- Admin: bỏ bước tạo biến thể; nhập `price` cho từng tài khoản (và cột `price`/`defaultPrice` khi nhập tệp); nhập `warrantyDurationDays` ở form Kho.
- Khách: lưới dùng `GET /listings`; thêm giỏ bằng `inventoryItemId`, bỏ ô số lượng; đọc `minPrice`, `totalAvailable` thay `variants[0].price`; xử lý `400 INVENTORY_NOT_AVAILABLE` khi thanh toán.
- Giỏ cũ của khách bị xóa khi nâng cấp dữ liệu.

## Chưa kiểm chứng

- Migration `up`/`down`/`up` trên bản sao dữ liệu thật và đối soát trước/sau (quickstart bước 6 của spec 008).
- Hai khách cùng thanh toán một tài khoản: đúng một người thành công (cần test đồng thời trên DB thật).
- Build, test và lint của code backend: sẽ ghi khi triển khai xong.
