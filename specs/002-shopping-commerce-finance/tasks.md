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

- [ ] T030 [US6] Rà `src/modules/finance/services/finance.service.ts`: ví/ledger chỉ của chủ sở hữu, phân trang qua `src/modules/finance/dto/query-finance.dto.ts`
- [ ] T031 [P] [US6] Kiểm tra migration/trigger ledger append-only và CHECK `balance >= 0` trong `src/database/migrations/`
- [ ] T032 [US6] Chạy đối soát số dư ví = tổng ledger (`GET /admin/wallets/reconciliation`) trên DB test
- [ ] T033 [P] [US6] Viết concurrency test wallet debit

---

## Phase 9: User Story 7 - Nạp tiền SePay và callback (Priority: P1)

- [ ] T034 [US7] Chạy `npx jest src/modules/finance/services/deposit.integration.spec.ts` và ghi kết quả
- [ ] T035 [P] [US7] Chạy `npx jest src/modules/finance/services/sepay-client.service.spec.ts` và ghi kết quả
- [ ] T036 [US7] Rà `src/modules/finance/services/deposit.service.ts` với `DEP-01..09` (min/max, mã nạp, 5 lệnh pending, `decide()`)
- [ ] T037 [P] [US7] Rà xác thực `Authorization: Apikey` và mã lỗi `INVALID_SIGNATURE`, `INVALID_WEBHOOK_PAYLOAD` trong `src/modules/finance/controllers/finance.controller.ts`
- [ ] T038 [P] [US7] Rà `UNSUPPORTED_PROVIDER` cho callback chung `/callbacks/payment-providers/SEPAY` so với [POST_callbacks_payment_provider](contracts/finance/POST_callbacks_payment_provider.md)
- [ ] T039 [US7] Quyết định dọn phần mẫu cũ trong `contracts/finance/POST_deposits.md` `[NEEDS CLARIFICATION: xem spec.md]`
- [ ] T040 [P] [US7] Quyết định tách `sepay-deposit-api.md` thành file endpoint riêng (admin events, sync, reconciliation, deposits config/list/detail) `[NEEDS CLARIFICATION: xem spec.md]`

---

## Phase 10: User Story 8 - Kho hàng số (Priority: P1)

- [ ] T041 [US8] Chạy `npx jest src/modules/inventory/services/inventory.service.spec.ts` và ghi kết quả
- [ ] T042 [US8] Kiểm tra response list/detail không có `payload`/`encryptedPayload` (`src/modules/inventory/services/inventory.service.ts` `toAdminResponse()`)
- [ ] T043 [P] [US8] Rà transition trạng thái với `src/modules/inventory/enums/inventory-status.enum.ts` và `dto/update-inventory-item.dto.ts`
- [ ] T044 [US8] Giới hạn sửa `productVariantId`/`payload` của hàng `SOLD` trong `InventoryService.update()` `[NEEDS CLARIFICATION: source chưa chặn]`
- [ ] T045 [P] [US8] Kiểm tra audit cho mọi thay đổi inventory của admin

---

## Phase 11: Polish

- [ ] T046 Chạy `npm run build` và `npm run lint`
- [ ] T047 Chạy `npm run test` toàn bộ
- [ ] T048 Chạy lại `node scripts/check-specs-links.mjs specs/002-shopping-commerce-finance` sau khi các mảng khác hoàn tất

## Dependencies & Execution Order

- Phase 1 -> Phase 2 -> các phase user story (độc lập, có thể song song).
- US2 phụ thuộc US1 (giỏ) và US6/US7 (ví có tiền); US4 phụ thuộc US2 (đơn đã thanh toán);
  US2 phụ thuộc US8 (kho có hàng).
