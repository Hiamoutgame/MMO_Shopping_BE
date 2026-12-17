# Implementation Plan: Bỏ biến thể sản phẩm, bán từng tài khoản TikTok

**Branch**: `008-remove-product-variant` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/008-remove-product-variant/spec.md`

## Summary

Xóa `ProductVariant` khỏi dữ liệu và mọi luồng bán. `Product` trở thành **Kho** (thêm `warrantyDurationDays`), `InventoryItem` là **tài khoản** (thêm `productId`, `price`). Giỏ, checkout ví, đơn QR và Partner nhận `inventoryItemId` và khóa đúng các tài khoản khách chọn thay cho `reserveForOrderItem(variantId)` lấy hàng cũ nhất. Thêm lưới công khai `GET /listings`, `GET /listings/:inventoryItemId`. Một migration mới chuyển dữ liệu rồi drop bảng `product_variants`. Chi tiết quyết định ở [research.md](research.md), dữ liệu ở [data-model.md](data-model.md), hợp đồng ở [contracts/](contracts/README.md).

## Technical Context

**Language/Version**: TypeScript 5.7

**Primary Dependencies**: NestJS 11, TypeORM 1.x, class-validator, decimal.js (qua `src/common/utils/money`)

**Storage**: PostgreSQL (migration TypeORM, `synchronize: false`)

**Testing**: Jest (unit/integration trong `src/**/*.spec.ts`), Playwright API test trên staging Docker (`npm run test:staging`)

**Target Platform**: Linux server (Docker, Render)

**Project Type**: web-service (modular monolith)

**Performance Goals**: lưới công khai trả một trang ≤ 100 tài khoản bằng một truy vấn có phân trang, dùng index `(product_id, status)` và `(status, price)`

**Constraints**: khóa tài khoản theo thứ tự `id` để tránh deadlock; không gọi HTTP trong transaction; tiền là decimal string

**Scale/Scope**: 6 module bị chạm (catalog, inventory, shopping, commerce, finance, partner) + support (kiểm tra tài khoản thay thế), 1 migration, 2 endpoint mới, 3 endpoint admin bị xóa, 1 endpoint giỏ bị xóa, ~12 endpoint đổi hợp đồng

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Nguyên tắc | Đánh giá | Kết quả |
|---|---|---|
| I. Quyền do backend thực thi | Endpoint admin giữ guard `ADMIN`; `/listings` công khai chỉ đọc; giỏ theo chủ phiên | Pass |
| II. Tiền và hàng nhất quán | Checkout ví/QR/Partner khóa `inventory_items` `FOR UPDATE` theo thứ tự id, đọc lại giá trong transaction, hủy cả giao dịch khi một tài khoản không khả dụng; snapshot giá/bảo hành trên dòng đơn; SOLD không quay lại AVAILABLE | Pass |
| III. Dữ liệu nhạy cảm | `/listings`, `/partner/inventory`, giỏ không trả `encryptedPayload`, `costPrice`, `metadata` | Pass |
| IV. Migration mới, không sửa lịch sử | Một migration mới `1796800300000-RemoveProductVariants`, có `down`; chạy up/down/up trên staging. Drop bảng ngay theo quyết định chủ shop, xem Complexity Tracking | Pass (có ghi chú) |
| V. Phân tầng module | Logic khóa tài khoản ở `InventoryService`, commerce/partner gọi qua service; không vòng import mới | Pass |
| VI. Hợp đồng API | 2 endpoint mới có hợp đồng đủ 10 mục; endpoint đổi cập nhật contract ở spec 001/002/004/007 | Pass |
| VII. Bằng chứng | Báo cáo cuối dẫn lệnh build/lint/test và kết quả thật | Pass |

Re-check sau Phase 1: không phát sinh vi phạm mới.

## Project Structure

### Documentation (this feature)

```text
specs/008-remove-product-variant/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── README.md                     # bảng endpoint mới / đổi / xóa
│   ├── GET_listings.md
│   └── GET_listings_id.md
├── checklists/requirements.md
└── tasks.md                          # /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── database/
│   ├── migrations/1796800300000-RemoveProductVariants.ts   # mới
│   └── seeds/                                               # bỏ tạo variant
├── modules/
│   ├── catalog/
│   │   ├── entities/product.entity.ts          # + warrantyDurationDays, bỏ relation variants
│   │   ├── entities/product-variant.entity.ts  # xóa
│   │   ├── enums/variant-status.enum.ts        # xóa
│   │   ├── enums/fulfillment-type.enum.ts      # xóa
│   │   ├── dto/variant.dto.ts                  # xóa
│   │   ├── dto/product.dto.ts                  # + warrantyDurationDays
│   │   ├── dto/query-listing.dto.ts            # mới
│   │   ├── controllers/listing.controller.ts   # mới: GET /listings, /listings/:id
│   │   ├── controllers/admin-catalog.controller.ts  # bỏ 3 route variants
│   │   └── services/catalog.service.ts, catalog-query.service.ts, listing.service.ts (mới)
│   ├── inventory/
│   │   ├── entities/inventory-item.entity.ts   # + productId, price; bỏ productVariantId
│   │   ├── dto/*.ts                            # productId + price
│   │   └── services/inventory.service.ts       # lockSellableItems / markReserved / markSold
│   ├── shopping/                               # CartItem theo inventoryItemId
│   ├── commerce/                               # OrderItem.productId; checkout + checkoutDirect
│   ├── finance/services/direct-payment-handler.service.ts  # dọn giỏ theo inventoryItemId
│   ├── partner/                                # chỉ inventoryItemId
│   └── support/services/support.service.ts     # tài khoản thay thế cùng Kho
tests/                                          # Playwright: helpers, cart, checkout, catalog, partner
```

**Structure Decision**: giữ modular monolith hiện có. Lưới công khai đặt trong `catalog` (đã phụ thuộc `InventoryItem` cho đếm tồn), tách `ListingService` để `catalog.service.ts` (1.040 dòng) không phình thêm.

## Phasing

1. **Docs/spec** (không phụ thuộc code): cập nhật quy tắc, spec 001/002/004/005/007, `docs/api`, entities.
2. **Nền**: migration + entity (Product, InventoryItem, CartItem, OrderItem), xóa ProductVariant/enum/DTO. Build phải pass trước khi sang bước sau.
3. **Theo user story**, mỗi bước build + Jest pass:
   - US2 admin Kho/tài khoản/import → US1 lưới + giỏ + checkout ví → US3 QR → US4 Partner → support thay thế cùng Kho.
4. **Seed + test Playwright**, chạy migration up/down/up và `npm run test:staging` trên staging Docker.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Drop `product_variants` và cột `product_variant_id` ngay trong đợt (Hiến pháp IV khuyến nghị archive sau kiểm kê) | Chủ shop chốt 17/12/2026: giữ bảng cũ làm code và người đọc dễ dùng nhầm khái niệm biến thể | "Ngừng dùng, drop sau" bị chủ shop loại. Bù rủi ro: migration có `down` dựng lại một biến thể mặc định mỗi Kho, đơn cũ giữ snapshot `variant_name`/`sku`/`unit_price`, chỉ chạy trên staging; DB thật cần sao lưu và đối soát số dòng trước khi chạy (quickstart bước 6) |
