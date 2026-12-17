# Research: Bỏ biến thể sản phẩm

## R1. Giá bán đặt ở đâu

- **Decision**: `inventory_items.price numeric(19,4) NOT NULL CHECK (price >= 0)`. Chỉ bán khi `price > 0`.
- **Rationale**: chủ shop chốt giá theo từng tài khoản. Hai tài khoản cùng Kho có số follow khác nhau thì giá khác nhau. `NOT NULL` vì dữ liệu cũ đều backfill được từ biến thể; tài khoản mới bắt buộc nhập giá.
- **Alternatives**: giá ở Kho (chủ shop loại); giá Kho mặc định + giá tài khoản ghi đè (hai nguồn giá, dễ sai báo giá).

## R2. Bảo hành đặt ở đâu và backfill thế nào

- **Decision**: `products.warranty_duration_days int NULL CHECK (>= 0)`. Backfill = `MAX(warranty_duration_days)` của các biến thể (kể cả đã soft-delete) của Kho.
- **Rationale**: chủ shop chốt bảo hành theo Kho. Lấy lớn nhất không làm thiệt khách; đơn cũ đã chụp `warranty_expires_at` nên không bị ảnh hưởng.
- **Alternatives**: dừng migration khi các biến thể có bảo hành khác nhau (buộc thao tác tay trên DB thật, không cần thiết).

## R3. Khóa đúng tài khoản khi bán

- **Decision**: thay `InventoryService.reserveForOrderItem(manager, variantId, orderItemId)` bằng hai bước:
  1. `lockSellableItems(manager, inventoryItemIds)`: `SELECT ... FROM inventory_items JOIN products ... WHERE id IN (...) ORDER BY id FOR UPDATE OF inventory_items`. Ném `INVENTORY_NOT_AVAILABLE` (400) nếu thiếu dòng, có dòng không `AVAILABLE`, `price <= 0`, Kho không `ACTIVE`/đã xóa, hoặc Kho là `buff-*`. Trả về tài khoản kèm Kho để tính tiền.
  2. `assignToOrderItem(manager, item, orderItemId, status, reservedUntil?)`: ví → `SOLD` + `soldAt`; QR → `RESERVED` + `reservedUntil`.
- **Rationale**: tính tiền từ dòng đã khóa, nên giá không đổi giữa lúc đọc và lúc ghi. Khóa theo thứ tự `id` tránh deadlock khi hai giỏ chứa cùng tập tài khoản. Không có nhánh "chọn hàng khác".
- **Alternatives**: `UPDATE ... WHERE status='AVAILABLE' RETURNING` từng dòng (atomic nhưng phải tạo order item trước, rollback phức tạp hơn khi tài khoản thứ hai lỗi; transaction vẫn rollback nên tương đương, nhưng khó trả lỗi gom).

## R4. Giỏ hàng

- **Decision**: `cart_items(cart_id, inventory_item_id)` unique, FK `inventory_items ON DELETE CASCADE`, bỏ `quantity` và `product_variant_id`. `POST /cart/items {inventoryItemId}` idempotent: đã có thì trả dòng cũ (200), mới thì 201. Xóa `PATCH /cart/items/:id`. Migration `DELETE FROM cart_items` trước khi đổi cột.
- **Rationale**: không suy được tài khoản cụ thể từ dòng giỏ theo biến thể; giỏ không phải dữ liệu tài chính. Thêm giỏ không giữ chỗ (FR-008).
- **Alternatives**: map dòng giỏ cũ sang tài khoản AVAILABLE cũ nhất (đúng kiểu cấp ngẫu nhiên mà D1 cấm).

## R5. Dòng đơn

- **Decision**: `order_items.product_id uuid NOT NULL` FK `products` (backfill từ biến thể); `variant_name`, `sku` thành nullable, đơn mới ghi `NULL`; giữ `quantity` và các CHECK (đơn mới luôn `quantity = 1`). Tài khoản đã giao vẫn liên kết qua `inventory_items.order_item_id` (không thêm cột mới).
- **Rationale**: giữ nguyên snapshot đơn cũ (BIZ-12), vẫn tra được Kho để báo cáo và kiểm tra bảo hành.
- **Alternatives**: thêm `order_items.inventory_item_id` (trùng với liên kết sẵn có, và đơn cũ quantity > 1 không map được một-một).

## R6. Lưới công khai

- **Decision**: `ListingService` trong module catalog, route `GET /listings` và `GET /listings/:inventoryItemId`, thay hợp đồng chưa triển khai `GET /products/:productId/inventory-items` của spec 004. Lọc: `status = AVAILABLE`, `price > 0`, Kho `ACTIVE`, chưa xóa, slug không bắt đầu `buff-`. Query: `productId`, `categoryId`, `search` (tên Kho, `publicMetadata->>'niche'`), `minPrice`, `maxPrice`, `sort` (`newest` mặc định, `price_asc`, `price_desc`), `page`, `pageSize` (≤ 100).
- **Rationale**: lưới "như sàn" gom tài khoản của mọi Kho, nên route không lồng dưới một Kho; lọc theo Kho vẫn có. Tên route khớp mục 4 kế hoạch K0–K5 đã được duyệt.
- **Alternatives**: giữ route lồng của spec 004 (không có lưới tổng).

## R7. Partner

- **Decision**: `CreatePartnerOrderDto.inventoryItemId` bắt buộc; bỏ `productVariantId`, `quantity` (`ValidationPipe` toàn cục bật `forbidNonWhitelisted` trong `src/main.ts`, nên trường cũ bị từ chối 400). `GET /partner/products` trả Kho với `minPrice`, `availableCount`, `warrantyDurationDays`; `GET /partner/inventory` trả tài khoản kèm `price`, lọc `productId`. Hash idempotency chỉ gồm `inventoryItemId` + `partnerReference`.
- **Rationale**: một đường bán duy nhất theo tài khoản (FR-013).

## R8. Loại giao hàng (`fulfillmentType`) và thuộc tính biến thể

- **Decision**: bỏ hẳn `FulfillmentType`, `durationDays`, `attributes`, `sku` biến thể. Mọi tài khoản TikTok giao tự động.
- **Rationale**: checkout hiện chỉ chấp nhận `AUTO`; các trường còn lại không có người dùng.

## R9. Bảo hành thay thế

- **Decision**: khi admin hoàn tất yêu cầu bảo hành, tài khoản thay thế phải cùng Kho với `order_items.product_id` (ngoài điều kiện `AVAILABLE` hiện có), lỗi `CONFLICT`.
- **Rationale**: có `product_id` trên dòng đơn nên kiểm tra rẻ; giải quyết ghi chú A12 trong `docs/business/use-case-review.md`.

## R10. Migration down

- **Decision**: `down` tạo lại `product_variants` (cột như migration gốc), chèn một biến thể mặc định cho mỗi Kho có tài khoản hoặc dòng đơn: `sku = 'LEGACY-' || products.id`, `name = 'Mặc định'`, `price = COALESCE(MIN(inventory_items.price), 0)`, `fulfillment_type = 'AUTO'`, `status = 'ACTIVE'`, `warranty_duration_days = products.warranty_duration_days`; gắn lại `product_variant_id` cho `inventory_items`, `order_items` theo Kho; `cart_items` để trống. Down làm mất giá riêng của từng tài khoản và tên biến thể gốc; ghi rõ trong comment migration.
- **Rationale**: đủ để quay lui code cũ trên staging; không hứa khôi phục nguyên trạng.
