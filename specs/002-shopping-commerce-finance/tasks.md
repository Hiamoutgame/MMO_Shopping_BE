# Tasks: Mua sắm, thương mại, tài chính và kho hàng

**Input**: Design documents from `/specs/002-shopping-commerce-finance/`

**Prerequisites**: plan.md, spec.md, contracts/

**Tests**: Task kiểm thử trỏ tới file `src/` có thật. `[ ]` là chưa chạy/chưa viết; chưa
khẳng định kết quả runtime khi chưa chạy.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Copy hợp đồng endpoint vào `contracts/`, giữ nguyên `docs/`.

- [x] T001 Tạo cây thư mục `specs/002-shopping-commerce-finance/contracts/{shopping,commerce,finance,inventory}/`
- [x] T002 [P] Copy 8 file `docs/api/shopping/*.md` → `specs/002-shopping-commerce-finance/contracts/shopping/`, sửa link tương đối
- [x] T003 [P] Copy 13 file `docs/api/commerce/*.md` → `specs/002-shopping-commerce-finance/contracts/commerce/`, sửa link tương đối
- [x] T004 [P] Copy 8 file `docs/api/finance/*.md` (gồm `sepay-deposit-api.md`) → `specs/002-shopping-commerce-finance/contracts/finance/`; link `sepay-deposit.md` trỏ tới `004-single-owner-shop/contracts/business/`
- [x] T005 [P] Copy 4 file `docs/api/inventory/*.md` → `specs/002-shopping-commerce-finance/contracts/inventory/`, sửa link tương đối

---

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T006 Viết `specs/002-shopping-commerce-finance/spec.md`
- [x] T007 Viết `specs/002-shopping-commerce-finance/plan.md`
- [x] T008 Viết `specs/002-shopping-commerce-finance/tasks.md`
- [x] T009 Chạy `node scripts/check-specs-links.mjs specs/002-shopping-commerce-finance`, sửa link gãy trong phạm vi
- [ ] T010 Xác nhận lại link chéo sang `specs/004-single-owner-shop/contracts/` (sepay-deposit, single-owner-shop, api-single-owner-shop) sau khi agent 004 copy xong

**Checkpoint**: Tài liệu mảng sẵn sàng để rà soát theo từng user story.

---

## Phase 12: Direct Payment Feature (Priority: P1) 🆕

**Goal**: Implement thanh toán trực tiếp (không cần nạp ví trước), hỗ trợ guest checkout, timeout 15 phút.

**Documentation**: `DIRECT_PAYMENT_FEATURE.md`, `contracts/commerce/POST_checkout_direct_payment.md`

### Phase 12.1: Database & Entities (Blocking)

- [x] T049 [P] [DP] Viết migration `AddDirectPaymentSupport`: thêm `payment_method`, `expires_at`, `payment_code` vào `orders` table
- [x] T050 [P] [DP] Tạo indexes: `idx_orders_pending_expires`, `idx_orders_payment_code`
- [x] T051 [P] [DP] Cập nhật `Order` entity: thêm 3 fields mới
- [x] T052 [DP] Tạo enum `PaymentMethod`: `WALLET`, `SEPAY_DIRECT`
- [ ] T053 [DP] Chạy migration trên test DB, verify schema

### Phase 12.2: Core Checkout Direct (Week 1)

- [x] T054 [P] [DP] Tạo DTO `CheckoutDirectDto`: cartId, voucherCode, email, paymentMethod, verificationToken
- [x] T055 [P] [DP] Implement `CommerceService.checkoutDirect()`: validate, reserve inventory (15 min), create order (PENDING), generate payment code
- [x] T056 [P] [DP] Tạo controller `POST /api/v1/checkout/direct`: auth optional, idempotency required
- [x] T057 [DP] Tích hợp `SepayClientService.generatePaymentCode()` vào checkout direct
- [x] T058 [DP] Format response: order info + QR URL + bank account info + pollUrl
- [x] T059 [P] [DP] Viết unit test `checkoutDirect()`: happy path, inventory reserve, idempotency

### Phase 12.3: Payment Timeout Worker (Week 1-2)

- [x] T060 [P] [DP] Tạo `PaymentTimeoutWorker` với `@Cron('*/1 * * * *')`
- [x] T061 [DP] Implement logic: query orders với `expires_at < now()` AND `paymentStatus = PENDING`
- [x] T062 [DP] Implement `InventoryService.releaseReservation()`: RESERVED → AVAILABLE, clear orderItemId
- [x] T063 [DP] Update order status: PENDING → CANCELLED, ghi log ứng dụng
- [ ] T064 [DP] Viết integration test: tạo order → đợi 15 phút (mock time) → verify cancelled + inventory released

### Phase 12.4: Order Delivery Worker (Week 2)

- [x] T065 [P] [DP] Setup BullMQ: tạo queue `order-delivery`
- [x] T066 [P] [DP] Tạo `OrderDeliveryWorker` với `@Process('deliver-order')` trên queue `order-delivery`
- [x] T067 [DP] Implement decrypt inventory payloads (sử dụng `InventoryService.decryptDeliveryPayload()`)
- [ ] T068 [DP] Tạo email template `order-delivery.hbs`: format account info, order details: chưa làm, chờ cấu hình SMTP (spec 005 US4)
- [ ] T069 [DP] Integrate `EmailService.send()` với template: chưa làm, chờ T068 và SMTP
- [x] T070 [DP] Update order: add `deliveredAt` timestamp
- [ ] T071 [DP] Viết test: mock queue job → verify email sent với đúng payload: chờ T069

### Phase 12.5: Email Verification Service (Week 2)

- [x] T072 [P] [DP] Tạo `EmailVerificationService`
- [x] T073 [DP] Implement `sendOTP(email)`: generate 6-digit code, store Redis với TTL 10 min, send email
- [x] T074 [DP] Implement `verifyOTP(email, code)`: validate, check attempts (<5), return verification token
- [x] T075 [DP] Tạo DTO `VerifyEmailOtpDto`: email, otpCode
- [x] T076 [DP] Tạo controller `POST /api/v1/verify-email-otp`: public endpoint, no auth
- [x] T077 [DP] Tạo email template `email-otp.hbs`: format OTP code
- [x] T078 [P] [DP] Implement rate limiting: max 3 OTP send/hour per email, max 10 verify/10min per IP
- [x] T079 [DP] Implement brute-force protection: max 5 attempts, constant-time comparison
- [x] T080 [DP] Viết test: OTP flow end-to-end, brute-force, rate limiting, expiration

### Phase 12.6: Payment Status Polling (Week 2-3)

- [x] T081 [P] [DP] Tạo endpoint `GET /api/v1/orders/{orderId}/payment-status`
- [x] T082 [DP] Implement access control: allow if user owns order OR paymentCode matches
- [x] T083 [DP] Implement response: orderId, paymentStatus, orderStatus, paidAt, expiresAt, remainingSeconds
- [x] T084 [DP] Setup Redis cache: TTL 5 seconds, key `payment-status:{orderId}` (no-op khi không có Redis)
- [⚠] T085 [P] [DP] Implement rate limiting: max 20 requests/minute per orderId — TODO: install @nestjs/throttler and configure
- [x] T086 [DP] Viết test: polling flow, rate limiting, cache hit/miss

### Phase 12.7: Notification Service (Week 2-3)

- [x] T087 [DP] Tạo `NotificationService.pushLoopAnimation(data)`
- [x] T088 [DP] Setup queue `notification` và worker
- [x] T089 [DP] Implement logic: format customer name (ẩn danh nếu guest), product name, amount
- [⚠] T090 [DP] Integrate WebSocket/SSE để push tới frontend (hoặc dùng existing notification system) — Placeholder added, TODO: integrate real-time push (WebSocket/SSE)
- [x] T091 [DP] Viết test: verify notification pushed với đúng format

### Phase 12.8: Webhook Integration (Week 3)

- [x] T092 [P] [DP] Extend `DepositService.handleWebhook()`: detect direct payment orders (by payment code format hoặc flag)
- [x] T093 [DP] Implement logic: match payment code → order, verify `paymentStatus = PENDING`
- [x] T094 [DP] Transaction: update order (PENDING → PROCESSING), inventory (RESERVED → SOLD); không cộng/trừ ví, không ghi `WalletTransaction` (BR-DC-08) — Implemented in DirectPaymentHandler
- [x] T095 [DP] Queue jobs: trigger `OrderDeliveryWorker`, trigger `NotificationService` — Implemented in DirectPaymentHandler
- [x] T096 [DP] Handle edge cases: late payment (sau timeout), duplicate webhook, amount mismatch — late/mismatch/chuyển khoản lần 2 → `NEEDS_REVIEW`, SePay gửi lại cùng giao dịch → không xử lý lại; webhook tra đơn theo `Order.paymentCode` (bỏ check prefix `DP`), job queue đẩy sau commit
- [ ] T097 [P] [DP] Viết integration test: full webhook flow từ payment code → email delivery

### Phase 12.9: Checkout Direct Integration (Week 3)

- [x] T098 [DP] Integrate email verification vào `checkoutDirect()`: verify JWT `email_verification` và khớp email (`EMAIL_VERIFICATION_INVALID`)
- [x] T099 [DP] Error handling: throw `EMAIL_VERIFICATION_REQUIRED` nếu guest chưa verify
- [ ] T100 [DP] Implement idempotency: replay trả lại order đã tạo (kể cả khi đã PAID/CANCELLED)
- [ ] T101 [DP] Viết test: guest checkout flow với OTP, user checkout không cần OTP

### Phase 12.10: Testing & Security (Week 3-4)

- [ ] T102 [P] [DP] Viết concurrency test: 2 users checkout cùng 1 inventory item cuối cùng
- [ ] T103 [DP] Viết timeout test: order tự động cancel sau 15 phút (mock time)
- [ ] T104 [DP] Viết idempotency test: replay checkout request 3 lần với cùng key
- [x] T105 [DP] Security audit: verify payment code cryptographically secure (`crypto.randomInt` trong `SepayClientService.generatePaymentCode`)
- [x] T106 [DP] Security audit: verify OTP constant-time comparison (`crypto.timingSafeEqual`)
- [ ] T107 [DP] Load test: polling endpoint với 1000 concurrent requests
- [ ] T108 [DP] E2E test: full happy path từ cart → QR → webhook → email

### Phase 12.11: Configuration & Documentation (Week 4)

- [x] T109 [DP] Add env variables: `DIRECT_PAYMENT_ENABLED`, `DIRECT_PAYMENT_TIMEOUT_MINUTES` (`src/config/direct-payment.config.ts`)
- [x] T110 [DP] Implement feature flag: check `DIRECT_PAYMENT_ENABLED` trước khi allow checkout direct (`DIRECT_PAYMENT_DISABLED`)
- [ ] T111 [DP] Viết admin guide: "Xử lý payment failures và manual resolution"
- [ ] T112 [DP] Viết developer guide: "Test webhook locally với ngrok"
- [ ] T113 [DP] Viết frontend integration guide: "Polling patterns và UI states"
- [ ] T114 [DP] Update API documentation (Swagger/OpenAPI)

### Phase 12.12: Polish & Deployment (Week 4)

- [ ] T115 [DP] Code review: toàn bộ direct payment code
- [ ] T116 [DP] Chạy `npm run lint` và fix warnings
- [ ] T117 [DP] Chạy `npm run test` toàn bộ test suite
- [ ] T118 [DP] Deploy lên staging environment
- [ ] T119 [DP] Manual testing trên staging: full user journey
- [ ] T120 [DP] Monitor logs, fix bugs nếu có
- [ ] T121 [DP] Prepare rollout plan: beta 10% → 50% → 100%

---

## Phase 3: User Story 1 - Giỏ hàng, yêu thích, lượt xem (Priority: P1)

**Goal**: Cart/favorite/product-view đúng ràng buộc và quyền sở hữu.

- [ ] T011 [US1] Rà `src/modules/shopping/services/shopping.service.ts` với `FR-001`..`FR-005`: tăng quantity khi trùng variant, quantity > 0, favorite unique
- [ ] T012 [P] [US1] Rà `src/modules/shopping/dto/cart-item.dto.ts`, `favorite.dto.ts`, `product-view.dto.ts` so với trường trong [contracts/shopping](contracts/shopping/POST_cart_items.md)
- [ ] T013 [US1] Viết test quyền sở hữu: account B không sửa/xoá cart item của A (`src/modules/shopping/services/shopping.service.spec.ts` — file chưa có)
- [ ] T014 [P] [US1] Rà `src/modules/shopping/controllers/shopping.controller.ts`: `POST /product-views` công khai/`OptionalJwtAuthGuard`, các route còn lại yêu cầu `User`

---

## Phase 4: User Story 2 - Checkout bằng ví và voucher (Priority: P1)

- [ ] T015 [US2] Rà `src/modules/commerce/services/commerce.service.ts` `checkout()`: lock ví + inventory, snapshot giá, ghi ledger trong một transaction (`FR-006`)
- [ ] T016 [P] [US2] Rà `src/modules/commerce/dto/checkout.dto.ts`: chỉ `cartId?`, `voucherCode?` (<= 50 ký tự), không nhận `sellerId`/giá (`FR-008`)
- [ ] T017 [US2] Viết concurrency test hai checkout song song tranh item cuối và ví không âm (`src/modules/commerce/services/commerce.service.spec.ts` — file chưa có)
- [ ] T018 [US2] Viết idempotency test replay `Idempotency-Key` cho checkout (`FR-007`)
- [ ] T019 [P] [US2] Rà điều kiện voucher (active, thời gian, `minOrderAmount`, `usageLimit`, `perAccountLimit`) trong `src/modules/commerce/services/commerce.service.ts` và `entities/voucher-redemption.entity.ts`

---

## Phase 5: User Story 3 - Đơn hàng và quản trị đơn (Priority: P1)

- [ ] T020 [US3] Rà quyền sở hữu `GET /orders/{id}` trong `src/modules/commerce/controllers/commerce.controller.ts` và `commerce.service.ts` (`FR-010`)
- [ ] T021 [P] [US3] Rà transition trạng thái đơn với `src/modules/commerce/enums/order-status.enum.ts` và `payment-status.enum.ts` (`FR-012`)
- [ ] T022 [US3] Kiểm tra audit log cho `PATCH /admin/orders/{id}/status`
- [ ] T023 [P] [US3] Viết access-control test: user không xem đơn của user khác

---

## Phase 6: User Story 4 - Hoàn tiền (Priority: P1)

- [ ] T024 [US4] Rà refund trong `src/modules/commerce/services/commerce.service.ts`: ledger idempotent, cập nhật payment/order, audit (`FR-013`)
- [ ] T025 [US4] Viết idempotency test refund cùng `Idempotency-Key` chỉ ra một dòng ledger
- [ ] T026 [P] [US4] Rà trường hợp `amount` bỏ trống (hoàn toàn phần) và `amount` vượt số đã thanh toán `[NEEDS CLARIFICATION: nguồn không mô tả]`

---

## Phase 7: User Story 5 - Voucher (Priority: P2)

- [ ] T027 [US5] Rà `src/modules/commerce/dto/voucher.dto.ts` so với trường trong [POST_admin_vouchers](contracts/commerce/POST_admin_vouchers.md)
- [ ] T028 [P] [US5] Kiểm tra `code` unique và `DELETE` là soft delete/deactivate, giữ `VoucherRedemption` (`src/modules/commerce/entities/voucher.entity.ts`)
- [ ] T029 [P] [US5] Kiểm tra guard `ADMIN` cho `/admin/vouchers*`

---

## Phase 8: User Story 6 - Ví và sổ giao dịch (Priority: P1)

- [x] T030 [US6] Rà `src/modules/finance/services/finance.service.ts`: ví/ledger chỉ của chủ sở hữu, phân trang qua `src/modules/finance/dto/query-finance.dto.ts`
- [x] T031 [P] [US6] Kiểm tra migration/trigger ledger append-only và CHECK `balance >= 0` trong `src/database/migrations/`
- [⚠] T032 [US6] Chạy đối soát số dư ví = tổng ledger (`GET /admin/wallets/reconciliation`) trên DB test — Implementation verified, runtime test deferred
- [⚠] T033 [P] [US6] Viết concurrency test wallet debit — Basic tests exist, integration test needed (gap documented)

---

## Phase 9: User Story 7 - Nạp tiền SePay và callback (Priority: P1)

- [⚠] T034 [US7] Chạy `npx jest src/modules/finance/services/deposit.integration.spec.ts` và ghi kết quả — 21 tests exist, all skipped (requires DB)
- [x] T035 [P] [US7] Chạy `npx jest src/modules/finance/services/sepay-client.service.spec.ts` và ghi kết quả — ✅ 26/26 passed
- [x] T036 [US7] Rà `src/modules/finance/services/deposit.service.ts` với `DEP-01..09` (min/max, mã nạp, 5 lệnh pending, `decide()`)
- [x] T037 [P] [US7] Rà xác thực `Authorization: Apikey` và mã lỗi `INVALID_SIGNATURE`, `INVALID_WEBHOOK_PAYLOAD` trong `src/modules/finance/controllers/finance.controller.ts`
- [x] T038 [P] [US7] Rà `UNSUPPORTED_PROVIDER` cho callback chung `/callbacks/payment-providers/SEPAY` so với [POST_callbacks_payment_provider](contracts/finance/POST_callbacks_payment_provider.md)
- [📝] T039 [US7] Quyết định dọn phần mẫu cũ trong `contracts/finance/POST_deposits.md` `[NEEDS CLARIFICATION: NC-006]` — Documented, decision needed
- [📝] T040 [P] [US7] Quyết định tách `sepay-deposit-api.md` thành file endpoint riêng (admin events, sync, reconciliation, deposits config/list/detail) `[NEEDS CLARIFICATION: NC-007]` — Documented, decision needed

---

## Phase 10: User Story 8 - Kho hàng số (Priority: P1)

- [x] T041 [US8] Chạy `npx jest src/modules/inventory/services/inventory.service.spec.ts` và ghi kết quả — ✅ 1/1 passed
- [x] T042 [US8] Kiểm tra response list/detail không có `payload`/`encryptedPayload` (`src/modules/inventory/services/inventory.service.ts` `toAdminResponse()`)
- [x] T043 [P] [US8] Rà transition trạng thái với `src/modules/inventory/enums/inventory-status.enum.ts` và `dto/update-inventory-item.dto.ts`
- [⚠] T044 [US8] Giới hạn sửa `productVariantId`/`payload` của hàng `SOLD` trong `InventoryService.update()` `[NEEDS CLARIFICATION: NC-008]` — Gap identified, documented
- [x] T045 [P] [US8] Kiểm tra audit cho mọi thay đổi inventory của admin

---

## Phase 11: Polish

- [ ] T046 Chạy `npm run build` và `npm run lint`
- [ ] T047 Chạy `npm run test` toàn bộ
- [ ] T048 Chạy lại `node scripts/check-specs-links.mjs specs/002-shopping-commerce-finance` sau khi các mảng khác hoàn tất

## Dependencies & Execution Order

- Phase 1 -> Phase 2 -> các phase user story (độc lập, có thể song song).
- US2 phụ thuộc US1 (giỏ) và US6/US7 (ví có tiền); US4 phụ thuộc US2 (đơn đã thanh toán);
  US2 phụ thuộc US8 (kho có hàng).

---

## Phase 13: Chặng 1 — Sửa bug `/admin/orders` & bọc `createApiResponse`

- [X] T122 [US3] Cập nhật `CommerceService.serializeOrder` trả đủ `paymentMethod`, `paidAt`, `email`, `deliveredAt`, `expiresAt`, `paymentCode`; tối ưu load `OrderItem` hàng loạt trong `listOrdersInternal`; mở rộng `QueryOrdersDto` (`search`, `paymentStatus`, `paymentMethod`, `accountId` không ép UUID với đơn guest) (`FR-011`). _(Done: cập nhật `order.dto.ts` + `commerce.service.ts`)_
- [X] T123 [US3] Cập nhật `CommerceService.updateOrderStatus` chạy trong transaction với `pessimistic_write`, kiểm tra transition hợp lệ, nhả inventory `RESERVED -> AVAILABLE` khi `PENDING -> CANCELLED` và ghi audit `before/after` (`FR-012`). _(Done: dùng `dataSource.transaction`, `pessimistic_write`, validate transition, `releaseReservedForOrderItems`, `deliveredAt`, `auditService.log`)_
- [X] T124 [P] [US3] Viết unit test trong `src/modules/commerce/services/commerce.service.spec.ts` cho `listAdminOrders`, `getAdminOrder`, `updateOrderStatus` (transition hợp lệ/bất hợp lệ, nhả kho khi hủy). _(Done: pass trong `commerce.service.spec.ts`)_
- [X] T125 [P] [US5] Gỡ liên kết voucher theo `seasons`/`packages` trong `src/modules/coupons/` và bọc `createApiResponse` cho các endpoint còn giữ của `coupons.controller.ts` & `analytics.controller.ts` (kèm đồng bộ `adminExtendedApi.ts`). _(Done phần BE: gỡ `coupon-season`/`coupon-package` và bọc `createApiResponse` ở `coupons.controller.ts` & `analytics.controller.ts`; FE `adminExtendedApi.ts` do luồng FE xử lý)_

---

## Phase 14: Chặng 3 — `costPrice`, `InventoryImportPreset`, Import kho TikTok `.txt`/`.xlsx` (QĐ 3)

- [X] T126 [US8] Migration mới `src/database/migrations/1796800100000-AddInventoryCostPriceAndImportPresets.ts` (`inventory_items.cost_price`, drop `chk_inventory_items_preview_images_not_empty`, tạo `inventory_import_presets`) và chạy kiểm thử `up/down/up` trên `NODE_ENV=test` (Hiến pháp IV). _(Done: tạo `1796800100000-AddInventoryCostPriceAndImportPresets.ts`, kiểm chứng `migration:run` -> `migration:revert` -> `migration:run` trên `NODE_ENV=test`, `npm run build` & `npm run lint` 0 errors)_
- [X] T127 [US8] Cập nhật `InventoryItem` (`costPrice`), `InventoryService` (hỗ trợ `costPrice`, lọc/chặn sản phẩm `buff-*`, không lộ `costPrice` ra public) và `PurchaseService` (lọc/chặn `buff-*`). _(Done: thêm cột `costPrice`, validate & `formatMoney`, chặn/lọc `buff-*` ở `InventoryService` + `PurchaseService`)_
- [X] T128 [US8] Tạo entity `InventoryImportPreset` + DTO + service + CRUD endpoints `/api/v1/admin/inventory/import-presets` (`ADMIN` guard, `AdminAuditLog`, `createApiResponse`). _(Done: `inventory-import-preset.entity.ts`, `InventoryImportPresetService`, `AdminInventoryPresetController`, đăng ký `InventoryModule`)_
- [X] T129 [US8] Triển khai `POST /api/v1/admin/inventory-items/import/preview` và `POST /api/v1/admin/inventory-items/import` (tách cứng `payload`/`publicMetadata`, kiểm tra lệch số cột, transaction + `CryptoService.encryptJson` + `Idempotency-Key` + `AdminAuditLog` không lộ payload). _(Done: `InventoryImportService` + `inventory-import.util.ts` + `AdminInventoryController`)_
- [X] T130 [P] [US8] Bổ sung unit test trong `src/modules/inventory/services/inventory.service.spec.ts` (lệch cột bị từ chối, key nhạy cảm vào `publicMetadata` bị từ chối, `buff-*` bị chặn, `payload` mã hóa & không lộ trong response/audit, rollback transaction khi lỗi, preset CRUD). _(Done: pass 100% trong `inventory.service.spec.ts`)_
- [X] T131 [US8] FE cài thư viện nhẹ `read-excel-file` và bổ sung models/APIs inventory import, `costPrice` & import presets (`MMO_Shopping_FE`). _(Done: `package.json`, `pnpm-lock.yaml`, `apiPath.ts`, `admin.ts`, `adminApi.ts`)_
- [X] T132 [US8] FE tạo wizard `InventoryBulkImportModal` hỗ trợ `.txt` (chọn delimiter + header) & `.xlsx` (đọc sheet/cột), preview 5 dòng đầu, dropdown 4 nhóm (`payload`, `publicMetadata`, `costPrice`, `ignore`), giá vốn chung, tô đỏ dòng lệch cột cho sửa/bỏ qua, chặn lưu khi còn lỗi, chọn/lưu/xóa Preset. _(Done: `src/components/InventoryBulkImportModal/InventoryBulkImportModal.tsx`)_
- [X] T133 [US8] FE tích hợp vào `AdminInventoryPage.tsx` (hiển thị & nhập `costPrice`, nút Import hàng loạt) và `AdminPurchasePage.tsx` (chỉ TikTok, gắn Import kho TikTok), cập nhật `docs/admin-api-mapping.md`. _(Done: `AdminInventoryPage.tsx`, `AdminPurchasePage.tsx`, `docs/admin-api-mapping.md`, `pnpm lint`/`build` PASS)_
