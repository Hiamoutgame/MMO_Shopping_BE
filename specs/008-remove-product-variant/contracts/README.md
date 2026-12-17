# Hợp đồng API của 008

Tiền tố `/api/v1`, envelope `{ success, data, message, errorCode }`, tiền là decimal string 4 chữ số lẻ.

## Endpoint mới

| Endpoint | Hợp đồng |
|---|---|
| `GET /listings` | [GET_listings.md](GET_listings.md) |
| `GET /listings/:inventoryItemId` | [GET_listings_id.md](GET_listings_id.md) |

Thay hợp đồng chưa triển khai [`GET /products/:productId/inventory-items`](../../004-single-owner-shop/contracts/api/GET_products_id_inventory_items.md) (dùng `GET /listings?productId=`).

## Endpoint bị xóa

| Endpoint | Thay bằng |
|---|---|
| `POST /admin/products/:id/variants` | Giá nhập trên tài khoản (`POST /admin/inventory-items`), bảo hành trên Kho (`PATCH /admin/products/:id`) |
| `PATCH /admin/variants/:id` | như trên |
| `DELETE /admin/variants/:id` | như trên |
| `PATCH /cart/items/:id` | Không còn số lượng; xóa dòng bằng `DELETE /cart/items/:id` |

## Endpoint đổi hợp đồng

Contract gốc được cập nhật tại chỗ trong spec sở hữu.

| Endpoint | Thay đổi | Contract |
|---|---|---|
| `POST /admin/products`, `PATCH /admin/products/:id` | Body thêm `warrantyDurationDays?: int ≥ 0 \| null`. Response bỏ `variants`, thêm `warrantyDurationDays`, `availableCount` | spec 001 |
| `GET /admin/products`, `GET /admin/products/:id` | Bỏ `variants`, thêm `warrantyDurationDays`, `availableCount`, `inventoryCount` | spec 001 |
| `GET /products`, `GET /products/:id` | Bỏ `variants`; `minPrice` (`null` khi hết), `totalAvailable` tính từ tài khoản đang bán; thêm `warrantyDurationDays`; filter `minPrice`/`maxPrice` áp lên giá tài khoản | spec 001 |
| `POST /admin/inventory-items` | Body `productId` (thay `productVariantId`), `price` bắt buộc | spec 002 |
| `PATCH /admin/inventory-items/:id` | Body `productId?`, `price?`; `409 CONFLICT` nếu tài khoản `RESERVED`/`SOLD` | spec 002 |
| `GET /admin/inventory-items`, `GET /admin/inventory-items/:id` | Query `productId` (thay `productVariantId`); response có `productId`, `price`, `product { id, name, slug }` | spec 002 |
| `POST /admin/inventory-items/import/preview`, `/import` | `productId` thay `productVariantId`; thêm `defaultPrice?`; mapping thêm đích `price`. Dòng không có giá và không có `defaultPrice` → lỗi dòng | spec 002 |
| `POST /cart/items` | Body `{ inventoryItemId }`. `201` dòng mới, `200` đã có. `400 INVENTORY_NOT_AVAILABLE` nếu không đang bán | spec 002 |
| `GET /cart` | Mỗi dòng: `id`, `inventoryItemId`, `price`, `isPurchasable`, `inventoryItem { previewImages, publicMetadata }`, `product { id, name, slug, imageUrl, warrantyDurationDays }`; bỏ `quantity`, `variant`, `availableQuantity` | spec 002 |
| `POST /checkout`, `POST /checkout/direct` | Request không đổi. Lỗi `400 INVENTORY_NOT_AVAILABLE` khi một tài khoản không còn bán, không cấp tài khoản khác | spec 002 |
| `GET /orders/:id`, `GET /admin/orders/:id` | Dòng đơn có `productId`; `variantName`, `sku` có thể `null` | spec 002 |
| `POST /partner/orders` | Body `{ inventoryItemId, partnerReference? }`; bỏ `productVariantId`, `quantity` | spec 007 |
| `GET /partner/products` | Bỏ `variants`; thêm `minPrice`, `availableCount`, `warrantyDurationDays` | spec 007 |
| `GET /partner/inventory` | Query `productId` (thay `productVariantId`); mỗi tài khoản có `price`, `productId`, `productName`; bỏ `productVariantId`, `sku`, `variantName` | spec 007 |
| `PATCH /admin/warranty-claims/:id` | `FULFILLED` yêu cầu tài khoản thay thế cùng Kho với dòng đơn, khác Kho → `409 CONFLICT` | spec 002/003 |
