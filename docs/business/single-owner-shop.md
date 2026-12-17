# Bối cảnh nghiệp vụ và yêu cầu khách hàng

Scope: Internal

Cập nhật ngày **03/12/2026** theo yêu cầu mới của khách hàng.

## Current Implementation

Các điểm dưới đây dựa trên mã nguồn trong workspace.

- Danh mục công khai trả danh sách và chi tiết sản phẩm qua `CatalogController`. Hiện trạng mã nguồn trước spec 008: `InventoryItem` liên kết với biến thể sản phẩm qua `productVariantId`. Quyết định đã chốt ngày 17/12/2026 ([spec 008](../../specs/008-remove-product-variant/spec.md), đang triển khai): bỏ hẳn biến thể, `Product` là Kho (có thời hạn bảo hành chung), `InventoryItem` thuộc Kho qua `productId` và có giá bán riêng; giỏ, checkout, QR và Partner dùng `inventoryItemId`; lưới công khai qua `GET /api/v1/listings`. [Controller danh mục](../../src/modules/catalog/controllers/catalog.controller.ts), [entity kho](../../src/modules/inventory/entities/inventory-item.entity.ts).
- Khi tạo hoặc cập nhật sản phẩm, `CatalogService.createProduct` và `CatalogService.updateProduct` dùng danh sách URL `imageUrls` để lưu ảnh ở cấp sản phẩm. Tải tệp ảnh cho từng tài khoản là yêu cầu mới. [Service danh mục](../../src/modules/catalog/services/catalog.service.ts).
- `AppModule` vẫn đăng ký `BuffTuongTacModule` (refactor từ `ChungSucModule`) và `CashbackModule`. [AppModule](../../src/app.module.ts).

## Planned / Proposed

### Phạm vi khách hàng đã yêu cầu

| Mã | Yêu cầu | Tiêu chí chấp nhận |
| --- | --- | --- |
| REQ-01 | Cung cấp đúng hai dịch vụ là **Bán tài khoản TikTok** và **Buff tương tác**. | Khách truy cập được hai dịch vụ. Tên gọi cũ (*Bán tài nguyên*, *Chung Sức*) được thống nhất/refactor sang hai dịch vụ này. |
| REQ-02 | Bày tài khoản TikTok theo dạng lưới như sàn. Mỗi ô là một tài khoản cụ thể. | Hai tài khoản khác nhau xuất hiện ở hai ô riêng. Khi khách chọn một ô, hệ thống xác định đúng tài khoản tương ứng. |
| REQ-03 | Hỗ trợ tải ảnh lên cho từng tài khoản TikTok đăng bán. | Chủ shop tải ảnh cho một tài khoản và khách thấy ảnh gắn với ô tài khoản đó. |

### Mô hình vận hành

Mô hình nghiệp vụ đã chốt trước đó là shop một chủ. Chủ shop dùng quyền `ADMIN` để đăng bán và vận hành. Khách dùng quyền `USER` để mua từ shop. Trong yêu cầu mới, cụm “kiểu như cái sàn” được hiểu là cách trình bày danh sách tài khoản theo từng ô. [Quy tắc nghiệp vụ](../rule/business.md).

### Các quyết định còn mở

- **Bán tài khoản TikTok.** Cần chốt thông tin công khai trên mỗi ô, yêu cầu về ảnh và quy trình bàn giao tài khoản.
- **Buff tương tác.** Cần chốt nền tảng áp dụng, loại tương tác, thông tin khách cung cấp, cách tính giá và quy trình xử lý đơn.
- **Luồng cũ.** Phạm vi hai dịch vụ áp dụng cho danh mục dành cho khách. Cần quyết định riêng cách xử lý tích hợp Hoàn Phí và các API, đơn hoặc dữ liệu lịch sử có liên quan khi triển khai.
