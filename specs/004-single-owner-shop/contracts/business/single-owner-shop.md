# Bối cảnh nghiệp vụ và yêu cầu khách hàng

Scope: Internal

Cập nhật ngày **03/12/2026** theo yêu cầu mới của khách hàng.

## Current Implementation

Các điểm dưới đây dựa trên mã nguồn trong workspace.

- Danh mục công khai trả danh sách và chi tiết sản phẩm qua `CatalogController`. Trong kho, `InventoryItem` thuộc một Kho (`Product`) qua `productId` và có `price` riêng (spec 008, đã bỏ biến thể). [Controller danh mục](../../../../src/modules/catalog/controllers/catalog.controller.ts), [entity kho](../../../../src/modules/inventory/entities/inventory-item.entity.ts).
- Khi tạo hoặc cập nhật sản phẩm, `CatalogService.createProduct` và `CatalogService.updateProduct` dùng danh sách URL `imageUrls` để lưu ảnh ở cấp sản phẩm. Tải tệp ảnh cho từng tài khoản là yêu cầu mới. [Service danh mục](../../../../src/modules/catalog/services/catalog.service.ts).
- `AppModule` vẫn đăng ký `BuffTuongTacModule` (refactor từ `ChungSucModule`) và `CashbackModule`. [AppModule](../../../../src/app.module.ts).

## Planned / Proposed

### Phạm vi khách hàng đã yêu cầu

| Mã | Yêu cầu | Tiêu chí chấp nhận |
| --- | --- | --- |
| REQ-01 | Cung cấp đúng hai dịch vụ là **Bán tài khoản TikTok** và **Buff tương tác**. | Khách truy cập được hai dịch vụ. Tên gọi cũ (*Bán tài nguyên*, *Chung Sức*) được thống nhất/refactor sang hai dịch vụ này. |
| REQ-02 | Bày tài khoản TikTok theo dạng lưới như sàn. Mỗi ô là một tài khoản cụ thể. | Hai tài khoản khác nhau xuất hiện ở hai ô riêng. Khi khách chọn một ô, hệ thống xác định đúng tài khoản tương ứng. |
| REQ-03 | Hỗ trợ tải ảnh lên cho từng tài khoản TikTok đăng bán. | Chủ shop tải ảnh cho một tài khoản và khách thấy ảnh gắn với ô tài khoản đó. |

### Mô hình vận hành

Mô hình nghiệp vụ đã chốt trước đó là shop một chủ. Chủ shop dùng quyền `ADMIN` để đăng bán và vận hành. Khách dùng quyền `USER` để mua từ shop. Trong yêu cầu mới, cụm “kiểu như cái sàn” được hiểu là cách trình bày danh sách tài khoản theo từng ô. [Quy tắc nghiệp vụ](../../../000-foundation/contracts/rule-business.md).

## Nghiệp vụ bán tài khoản TikTok (REQ-01)
### Thông tin tài khoản cần lưu (Quyết định đã chốt - 05/12/2026)
| Thông tin | Lưu ở đâu | Ai xem được | Mục đích |
|-----------|-----------|-------------|----------|
| Username, password, recovery email | `InventoryItem.encryptedPayload` (text) | Chỉ khách đã mua (order COMPLETED) | Credentials để đăng nhập TikTok |
| Follower count, video count, niche, engagement rate, account age | `InventoryItem.publicMetadata` (jsonb) | Public - khách xem trước mua | Thông tin kênh để khách đánh giá |
| Screenshot profile, stats dashboard, sample videos | `InventoryItem.previewImages` (text[]) | Public - khách xem trước mua | Ảnh minh họa account |
| Rating, comment | `ProductReview` table | Public - khách xem trước mua | Đánh giá chất lượng từ người mua trước |
### REQ-02 clarified: "Mỗi ô là một tài khoản cụ thể"
**Nghĩa**: API phải expose list từng `InventoryItem` (không chỉ Product aggregate).
**Implementation**:
- Endpoint: `GET /v1/listings` (thay `GET /v1/products/:productId/inventory-items`, [spec 008](../../../008-remove-product-variant/contracts/GET_listings.md))
- Response: array of items, mỗi item có ID riêng
- Frontend: render grid, mỗi ô map 1-1 với 1 item
- Add to cart: truyền `inventoryItemId` (`POST /cart/items { inventoryItemId }`)
### REQ-03 clarified: "Admin cấu hình các hình ảnh của acc"
**Nghĩa**: Admin upload ảnh cho TỪNG InventoryItem, không phải ảnh chung Product.
**Implementation**:
- Entity: thêm `preview_images text[]` vào `inventory_items` table
- API: `POST /v1/admin/inventory-items/:id/images` (multipart upload)
- Storage: S3-compatible hoặc local folder `/public/inventory-previews/`
- Validation: format (jpg/png/webp), size (<5MB), resize (max 1200x1200)
### Review system (Yêu cầu mới - 05/12/2026)
**Business rules**:
- User chỉ review account ĐÃ MUA (qua OrderItem)
- Mỗi OrderItem chỉ review 1 lần (UNIQUE constraint)
- Rating 1-5 sao, comment tùy chọn
- Review gắn với InventoryItem cụ thể (không phải Product chung)
- Rating aggregate (average, count) hiển thị trên grid
**Anti-abuse**:
- Rate limit: max 10 reviews/day/user
- Admin có thể flag review để xem xét
- Verified purchase badge (auto nếu có OrderItem)
