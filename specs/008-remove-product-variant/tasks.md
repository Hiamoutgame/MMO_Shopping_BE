---

description: "Tasks: bỏ biến thể sản phẩm, bán từng tài khoản TikTok"
---

# Tasks: Bỏ biến thể sản phẩm, bán từng tài khoản TikTok

**Input**: `specs/008-remove-product-variant/` — [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/README.md), [quickstart.md](quickstart.md)

**Tests**: Hiến pháp §3 bắt buộc test concurrency kho, access-control và secret redaction; các test Jest/Playwright hiện có dùng variant phải viết lại. Vì vậy có task test trong từng story.

**Organization**: theo user story. US5 (chuyển dữ liệu) là nền nên nằm ở Phase 2.

**Lưu ý build**: đổi entity ở Phase 2 làm các module còn lại không biên dịch cho tới hết Phase 6. Chạy `npm run build` làm checkpoint sau T030; trước đó kiểm tra từng file bằng `npx tsc --noEmit -p tsconfig.json` chỉ để đọc lỗi của file mình sửa.

## Phase 1: Setup

- [X] T001 Ghi lại baseline trước khi sửa: `npm run build`, `npx jest src/modules` và danh sách file còn `ProductVariant|productVariantId|product_variant` trong `src/` và `tests/`, lưu vào `specs/008-remove-product-variant/baseline.md`

---

## Phase 2: Foundational (US5 — dữ liệu chuyển sang mô hình mới)

**Goal**: schema và entity theo data-model; dữ liệu cũ chuyển không mất lịch sử (spec US5, FR-014, FR-015).

**Independent Test**: quickstart bước 2 (migration up/down/up) và đối soát trong data-model mục "Đối soát trước/sau".

- [X] T002 [US5] Viết migration `src/database/migrations/1796800300000-RemoveProductVariants.ts` theo thứ tự `up` và `down` trong data-model.md (mục "Thứ tự `up`", research R10): thêm `Product.warrantyDurationDays`, `InventoryItem.productId`, `InventoryItem.price`, `OrderItem.productId`; backfill; đổi `CartItem` sang `inventoryItemId`; `OrderItem.variantName`, `OrderItem.sku` nullable; drop `product_variant_id`, bảng `product_variants`, enum type. Tên FK/index/enum cũ tra trong `src/database/migrations/1787639706841-ExpandSchemaForSupportFlow.ts` và `1787639706843-AddCatalogIndexes.ts`. Không sửa migration cũ
- [X] T003 [P] [US5] Cập nhật `src/modules/catalog/entities/product.entity.ts`: thêm `warrantyDurationDays` (data-model.md `Product.warrantyDurationDays`), bỏ relation `variants`
- [X] T004 [P] [US5] Cập nhật `src/modules/inventory/entities/inventory-item.entity.ts`: thêm `productId` + relation `product`, `price` (data-model.md `InventoryItem.productId`, `InventoryItem.price`), bỏ `productVariantId`/`productVariant`, đổi decorator index theo data-model
- [X] T005 [P] [US5] Cập nhật `src/modules/shopping/entities/cart-item.entity.ts`: `inventoryItemId` + relation `inventoryItem`, unique `uq_cart_items_cart_inventory_item` (data-model.md `CartItem.inventoryItemId`), bỏ `quantity`, `productVariantId`, CHECK quantity
- [X] T006 [P] [US5] Cập nhật `src/modules/commerce/entities/order-item.entity.ts`: `productId` + relation `product` (data-model.md `OrderItem.productId`), `variantName`/`sku` nullable (data-model.md `OrderItem.variantName`, `OrderItem.sku`), bỏ `productVariantId`
- [X] T007 [US5] Xóa `src/modules/catalog/entities/product-variant.entity.ts`, `src/modules/catalog/enums/variant-status.enum.ts`, `src/modules/catalog/enums/fulfillment-type.enum.ts`, `src/modules/catalog/dto/variant.dto.ts`; gỡ đăng ký `ProductVariant` khỏi `src/modules/catalog/catalog.module.ts`, `src/modules/partner/partner.module.ts` và mọi `TypeOrmModule.forFeature`/data-source entity list
- [X] T008 [US5] Trong `src/modules/inventory/services/inventory.service.ts` thay `reserveForOrderItem` bằng `lockSellableItems(manager, inventoryItemIds)` và `assignToOrderItem(manager, item, orderItemId, status, reservedUntil?)` theo research R3 (khóa `FOR UPDATE` theo thứ tự `id`, điều kiện "đang bán" trong data-model.md mục inventory_items, lỗi `INVENTORY_NOT_AVAILABLE`); giữ các hàm nhả hàng QR hiện có

**Checkpoint**: migration chạy được trên staging (quickstart bước 2) dù code các module chưa biên dịch hết.

---

## Phase 3: User Story 2 — Chủ shop quản lý Kho và tài khoản (P1)

**Goal**: admin tạo Kho có bảo hành, tạo/sửa/nhập tài khoản có Kho và giá; không còn API biến thể.

**Independent Test**: spec US2 Independent Test; quickstart bước 4.1, 4.2, 4.7.

- [X] T009 [P] [US2] `src/modules/catalog/dto/product.dto.ts`: thêm `warrantyDurationDays?: int ≥ 0 | null` cho create/update (data-model.md `Product.warrantyDurationDays`)
- [X] T010 [US2] `src/modules/catalog/services/catalog.service.ts`: bỏ mọi code biến thể (create/update/delete variant, `variantRepository`, `minPrice(variants)`); response admin product bỏ `variants`, thêm `warrantyDurationDays`, `availableCount`, `inventoryCount` theo contracts/README.md; lưu `warrantyDurationDays` khi tạo/sửa
- [X] T011 [US2] `src/modules/catalog/controllers/admin-catalog.controller.ts`: xóa route `POST products/:id/variants`, `PATCH variants/:id`, `DELETE variants/:id` và Swagger liên quan; sửa `src/common/swagger/swagger-tags.ts` nếu có tag biến thể
- [X] T012 [US2] `src/modules/catalog/services/catalog-query.service.ts`: bỏ `getActiveVariant`, `countAvailableByVariant`; thêm `getActiveTikTokProduct(productId)` và `countSellableByProduct(productIds)` dùng điều kiện "đang bán" của data-model.md
- [X] T013 [P] [US2] `src/modules/inventory/dto/create-inventory-item.dto.ts`, `update-inventory-item.dto.ts`, `query-inventory-items.dto.ts`: `productId` thay `productVariantId`, `price` decimal string (data-model.md `InventoryItem.price`, `InventoryItem.productId`)
- [X] T014 [US2] `src/modules/inventory/services/inventory.service.ts` + `src/modules/inventory/utils/inventory-response.ts`: tạo/sửa/liệt kê theo `productId` và `price`; chặn đổi `productId`/`price` khi `RESERVED`/`SOLD` (`409 CONFLICT`); response admin có `productId`, `price`, `product { id, name, slug }`; audit metadata dùng `productId`
- [X] T015 [US2] `src/modules/inventory/dto/inventory-import.dto.ts` + `src/modules/inventory/services/inventory-import.service.ts` (+ `inventory-import-preset.service.ts` nếu preset lưu đích mapping): `productId` thay `productVariantId`, `defaultPrice?`, đích mapping `price`; dòng thiếu giá và không có `defaultPrice` là lỗi dòng, không ghi dở lô; audit `targetType: 'Product'`
- [X] T016 [P] [US2] Viết lại `src/modules/catalog/services/catalog.service.spec.ts` và `src/modules/inventory/services/inventory.service.spec.ts` theo mô hình mới, thêm ca: đổi giá tài khoản SOLD bị từ chối; response admin không có `encryptedPayload`

---

## Phase 4: User Story 1 — Lưới tài khoản và mua đúng tài khoản bằng ví (P1) 🎯 MVP

**Goal**: lưới công khai theo tài khoản, giỏ theo `inventoryItemId`, checkout ví bán đúng tài khoản.

**Independent Test**: spec US1 Independent Test; quickstart bước 4.3–4.6.

- [X] T017 [P] [US1] Tạo `src/modules/catalog/dto/query-listing.dto.ts` theo query params của contracts/GET_listings.md
- [X] T018 [US1] Tạo `src/modules/catalog/services/listing.service.ts` (`listListings`, `getListing`) theo contracts/GET_listings.md và contracts/GET_listings_id.md; serialize chỉ các trường công khai trong hợp đồng
- [X] T019 [US1] Tạo `src/modules/catalog/controllers/listing.controller.ts` (`@Controller('v1/listings')`, public) và đăng ký controller/service trong `src/modules/catalog/catalog.module.ts`
- [X] T020 [US1] `src/modules/catalog/services/catalog.service.ts` phần public: `listPublicProducts`/`serializePublicProducts` tính `minPrice`, `totalAvailable` từ tài khoản đang bán, lọc `minPrice`/`maxPrice` theo `InventoryItem.price`, thêm `warrantyDurationDays`, bỏ `variants` (contracts/README.md dòng `GET /products`)
- [X] T021 [P] [US1] `src/modules/shopping/dto/cart-item.dto.ts`: body `{ inventoryItemId }`; xóa DTO cập nhật số lượng
- [X] T022 [US1] `src/modules/shopping/services/shopping.service.ts` + `src/modules/shopping/controllers/shopping.controller.ts`: `addCartItem` kiểm tra tài khoản đang bán, idempotent (đã có → 200 trả dòng cũ, mới → 201); `GET /cart` theo contracts/README.md; xóa `PATCH cart/items/:id`; hàm dọn giỏ sau mua nhận danh sách `inventoryItemId` thay cho `{productVariantId, quantity}`
- [X] T023 [US1] `src/modules/commerce/services/commerce.service.ts` checkout ví: lấy `inventoryItemId` từ giỏ, gọi `lockSellableItems`, tính tiền từ `InventoryItem.price` đã khóa, tạo một `OrderItem` mỗi tài khoản (`quantity 1`, `productId`, `productName`, `variantName`/`sku` null, `warrantyExpiresAt` từ `Product.warrantyDurationDays`), `assignToOrderItem(..., SOLD)`; `getVoucherResult`/tính subtotal theo giá tài khoản; serialize dòng đơn có `productId`
- [X] T024 [P] [US1] `src/modules/commerce/dto/order.dto.ts`: dòng đơn có `productId`, `variantName`/`sku` nullable
- [X] T025 [P] [US1] Viết lại `src/modules/shopping/services/shopping.service.spec.ts` và `src/modules/commerce/services/commerce.service.spec.ts`: thêm giỏ trùng không nhân đôi; checkout B không cấp A; một tài khoản đã bán → hủy cả giao dịch, ví không đổi

---

## Phase 5: User Story 3 — QR giữ và bán đúng tài khoản (P2)

**Goal**: đơn QR giữ đúng tài khoản, thanh toán bán đúng, hết hạn nhả đúng.

**Independent Test**: spec US3 Independent Test; quickstart bước 5 dòng 1.

- [X] T026 [US3] `src/modules/commerce/services/commerce.service.ts` `checkoutDirect`: dùng `lockSellableItems` + `assignToOrderItem(..., RESERVED, expiresAt)` giống T023; kiểm tra worker `src/modules/commerce/workers/payment-timeout.worker.ts` nhả đúng tài khoản theo `orderItemId` (không còn tham chiếu biến thể)
- [X] T027 [US3] `src/modules/finance/services/direct-payment-handler.service.ts`: khi đơn được trả, chuyển tài khoản `RESERVED` → `SOLD` theo `orderItemId` và dọn giỏ theo danh sách `inventoryItemId` của đơn (hàm mới ở T022)
- [X] T028 [P] [US3] Viết lại `src/modules/finance/services/direct-payment-handler.service.spec.ts` và `src/modules/finance/services/direct-payment.integration.spec.ts` theo mô hình mới: giữ B, A vẫn bán; chỉ dòng giỏ B bị xóa

---

## Phase 6: User Story 4 — Đối tác mua theo mã tài khoản (P2)

**Goal**: Partner chỉ mua theo `inventoryItemId`, đọc Kho/tài khoản không có biến thể.

**Independent Test**: spec US4 Independent Test; quickstart bước 5 dòng 2.

- [X] T029 [P] [US4] `src/modules/partner/dto/partner-commerce.dto.ts`: `inventoryItemId` bắt buộc, bỏ `productVariantId`, `quantity`; query inventory dùng `productId` (research R7)
- [X] T030 [US4] `src/modules/partner/services/partner-commerce.service.ts`, `src/modules/partner/utils/partner-openapi.util.ts`, `src/modules/partner/services/partner-api-key.service.ts`: mua qua `lockSellableItems` + `assignToOrderItem(..., SOLD)`; hash idempotency `{inventoryItemId, partnerReference}`; `GET /partner/products` và `GET /partner/inventory` theo contracts/README.md; OpenAPI đồng bộ DTO
- [X] T031 [P] [US4] Viết lại `src/modules/partner/services/partner.service.spec.ts`: mua theo mã đúng tài khoản; body cũ bị từ chối; response không có `costPrice`/payload

**Checkpoint**: `npm run build` pass; `grep -rn "ProductVariant\|productVariantId\|product_variant" src --include=*.ts` chỉ còn migration `1796800300000`.

---

## Phase 7: Polish & Cross-Cutting

- [X] T032 `src/modules/support/services/support.service.ts`: hoàn tất bảo hành yêu cầu tài khoản thay thế cùng Kho với `OrderItem.productId` (research R9), khác Kho → `409 CONFLICT`; thêm ca vào `src/modules/support/services/support.service.spec.ts`
- [X] T033 Cập nhật seed: `src/database/seeds/**` và `tests/staging/seed.staging.ts` tạo Kho (có `warrantyDurationDays`) và tài khoản có `price`, không tạo biến thể; giữ số liệu A–E của kế hoạch K0a (A vốn 60.000đ, B 80.000đ, C thiếu vốn, D vốn 0đ, cùng giá bán 100.000đ; E giá 50.000đ)
- [X] T034 [P] Viết lại Playwright helper `tests/helpers/test-data.ts`, `tests/helpers/orders.ts` theo `productId` + `price` + `inventoryItemId`
- [X] T035 Viết lại test Playwright dùng biến thể: `tests/shopping/cart.spec.ts`, `tests/commerce/checkout.spec.ts`, `tests/catalog/catalog-admin.spec.ts`, `tests/business-rules/voucher.spec.ts`, `tests/e2e/payment-status-polling.spec.ts`, `tests/pricing/price-engine.spec.ts`, `tests/security/api-contract.spec.ts`, `tests/security/data-leak.spec.ts`, `tests/security/rbac.spec.ts`, `tests/security/session-revocation.spec.ts`; thêm `tests/catalog/listings.spec.ts` (không lộ `costPrice`/payload, ẩn RESERVED/SOLD/giá 0/Kho Buff) và ca tranh mua B (hai request đồng thời, đúng một thành công)
- [X] T036 Chạy kiểm tra theo quickstart.md bước 1–3: build, eslint các file đã sửa, `npx jest src/modules`, migration up/down/up trên staging, `npm run test:staging`; ghi kết quả thật (đạt/lỗi/chưa chạy, so với baseline T001) vào `specs/008-remove-product-variant/baseline.md`

---

## Phase 8: Tài liệu và spec có hiệu lực

Không sửa `specs/000-foundation/history/`, `specs/004-single-owner-shop/history/`, `docs/note/`, `IMPLEMENTATION_REPORT.md` (tài liệu lịch sử).

- [X] T037 [P] Quy tắc: BIZ-07, BIZ-08 trong `docs/rule/business.md` và `specs/000-foundation/contracts/rule-business.md` (Kho + tài khoản có giá riêng, bảo hành theo Kho, không biến thể); câu hỏi giá vốn biến thể trong `docs/business/admin-panel.md`
- [X] T038 [P] Nghiệp vụ: `docs/business/single-owner-shop.md` (Current Implementation), `docs/business/commerce-tiktok.md`, glossary `docs/README.md`, dòng D1 trong `../MMO_Shopping_FE/docs/ke-hoach-kinh-doanh.md`, `../MMO_Shopping_FE/docs/inventory-product-media.md` (ví dụ response `GET /products`)
- [X] T039 [P] Dữ liệu: `docs/database/entities.md`, `specs/000-foundation/contracts/entities.md`, `specs/000-foundation/spec.md`, `specs/000-foundation/contracts/user-story.md`, `docs/database/userStory.md`
- [X] T040 [P] Spec 001: `specs/001-identity-catalog/spec.md`, `plan.md`, `tasks.md` (ghi chú task biến thể đã thay bởi 008, không xóa lịch sử tick), contract `GET_products.md`, `GET_products_id.md`, `GET_admin_products*.md`, `POST/PATCH_admin_products*.md`; xóa `POST_admin_products_id_variants.md`, `PATCH_admin_variants_id.md`, `DELETE_admin_variants_id.md` cùng bản mirror trong `docs/api/catalog/`
- [X] T041 [P] Spec 002: `specs/002-shopping-commerce-finance/spec.md`, contracts shopping (`POST_cart_items.md`, `GET_cart.md`, xóa `PATCH_cart_items_id.md`), inventory (`POST/PATCH/GET_admin_inventory_items*.md`, import, preview), commerce (`POST_checkout.md`, `POST_checkout_direct_payment.md`, `GET_orders_id.md`, `GET_admin_orders_id.md`) và mirror trong `docs/api/`
- [X] T042 [P] Spec 004, 005, 007: `specs/004-single-owner-shop/contracts/api/GET_products_id_inventory_items.md` (đánh dấu thay bởi `GET /listings`), `specs/004-single-owner-shop/spec.md`, `contracts/api-single-owner-shop.md`, `contracts/business/single-owner-shop.md`; `specs/005-admin-panel/spec.md` (giá vốn), `contracts/api-admin-panel.md`; `specs/007-user-partner-api/spec.md`, `data-model.md`, contract `POST_partner_orders.md`, `GET_partner_products.md`, `GET_partner_inventory.md`
- [X] T043 [P] Mục lục và quy ước: `docs/api/README`, `specs/000-foundation/contracts/api-index.md`, `docs/rule/conventions.md`, `specs/000-foundation/contracts/rule-conventions.md`, `docs/api/single-owner-shop.md`, `docs/plan/spec-implementation-roadmap.md`; chạy `node docs/api/check_api_docs.mjs` nếu script còn dùng
- [X] T044 Ghi bản ghi thay đổi `docs/changes/remove-product-variant-2026-12-17.md` (quyết định, migration, endpoint xóa/đổi, ảnh hưởng FE) và thêm dòng 008 vào `specs/README.md`

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 (T002–T008) → Phase 3 (US2) → Phase 4 (US1) → Phase 5 (US3) → Phase 6 (US4) → Phase 7 → T036.
- US1 phụ thuộc US2 (cần tài khoản có giá, `catalog-query` mới). US3 phụ thuộc T022/T023. US4 chỉ phụ thuộc Phase 2 nhưng chạy sau US1 để tránh hai người cùng sửa `inventory.service.ts`.
- Phase 8 (T037–T044) độc lập với code, chạy song song với Phase 2–7.

## Parallel Example

```text
Phase 2: T003, T004, T005, T006 cùng lúc (khác file), rồi T007, T008.
Phase 3: T009 và T013 song song; T016 sau T010–T015.
Phase 8: T037–T043 song song (khác file), T044 cuối.
```

## Implementation Strategy

1. **MVP**: Phase 1–4 (US5 + US2 + US1): admin tạo Kho/tài khoản, khách mua đúng tài khoản bằng ví.
2. Thêm US3 (QR), US4 (Partner), Phase 7.
3. Checkpoint build sau T030; T036 là điều kiện hoàn tất. Không đánh dấu xong nếu test chưa chạy thật (Hiến pháp VII).
