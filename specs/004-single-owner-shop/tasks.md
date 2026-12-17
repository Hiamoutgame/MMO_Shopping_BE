# Tasks: Mô hình một chủ shop, tạm ngừng seller, hai dịch vụ chính

**Input**: Design documents from `/specs/004-single-owner-shop/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), contracts/, history/

**Tests**: Các task kiểm thử dưới đây là rà soát/kiểm thử trên code hiện có hoặc việc còn mở theo
[plan gốc](history/plan-single-owner-shop.md). Task `[ ]` là **chưa làm**; không đánh `[x]` khi
chưa có bằng chứng chạy thật.

**Organization**: Tasks are grouped by user story. `[x]` = đã xong; `[ ]` = chưa làm.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (copy tài liệu từ docs/)

**Purpose**: Dựng cây `specs/004-single-owner-shop/` từ `docs/`, giữ nguyên `docs/`.

- [x] T001 Tạo cây `contracts/business/`, `history/{changes,research,note/plan,bugs}/`
- [x] T002 [P] Copy `docs/business/single-owner-shop.md` → `contracts/business/single-owner-shop.md`
- [x] T003 [P] Copy `docs/business/buff-tuong-tac.md` → `contracts/business/buff-tuong-tac.md`
- [x] T004 [P] Copy `docs/business/sepay-deposit.md` → `contracts/business/sepay-deposit.md`
- [x] T005 [P] Copy `docs/api/single-owner-shop.md` → `contracts/api-single-owner-shop.md`
- [x] T006 [P] Copy `docs/plan/single-owner-shop.md` → `history/plan-single-owner-shop.md`
- [x] T007 [P] Copy `docs/changes/*` (2 file) → `history/changes/`
- [x] T008 [P] Copy `docs/research/*` (2 `.md` + 1 `.json`, giữ nguyên tên tiếng Việt có dấu cách) → `history/research/`
- [x] T009 [P] Copy `docs/note/*` (5 `.md`) và `docs/note/plan/{dau_api.md,image.png}` → `history/note/`
- [x] T010 [P] Copy `docs/bugs/login-timeout-investigation-2026-10-22.md` → `history/bugs/`
- [x] T011 Viết lại link tương đối theo vị trí mới (cross-area theo bảng ánh xạ; link code tính lại `../`;
  link FE trỏ `../MMO_Shopping_FE/`); link tới file không còn tồn tại chuyển thành chú thích

---

## Phase 2: Foundational (blocking)

- [x] T012 Viết `specs/004-single-owner-shop/spec.md`
- [x] T013 Viết `specs/004-single-owner-shop/plan.md` (kèm Constitution Check)
- [x] T014 Viết `specs/004-single-owner-shop/tasks.md` (file này)
- [x] T015 Chạy `node scripts/check-specs-links.mjs specs/004-single-owner-shop` và sửa link gãy trong phạm vi
- [ ] T016 Chốt các điểm `[NEEDS CLARIFICATION]` ở `spec.md` (FR-006, FR-007, FR-008, FR-030) với chủ dự án
- [ ] T017 Ghi baseline `npm run build`, `npm run lint`, `npm test -- --runInBand` (BE) và `npm run lint`/`npm run build` (FE) trước khi sửa code mới, phân biệt lỗi sẵn có (plan giai đoạn 0)

---

## Phase 3: User Story 1 - Mô hình một chủ shop, seller tạm ngừng (Priority: P1)

**Goal**: Chỉ `USER`/`ADMIN`; namespace seller trả 410. **Independent Test**: test dưới đây.

- [x] T018 [US1] Đối chiếu `src/modules/sellers/controllers/sellers.controller.ts`: handler `@All(['', '*path'])` ném `GoneException` với `FEATURE_RETIRED`, `ApiExcludeController` (FR-001)
- [x] T019 [US1] Đối chiếu `src/common/auth/account-role.ts`: `ACTIVE_ROLE_CODES = ['USER','ADMIN']`, `getEffectiveRoleCode` (FR-004)
- [x] T020 [P] [US1] Đối chiếu `src/modules/identity/services/account.service.ts` `resolveAssignableRole` và `src/modules/identity/services/role.service.ts` (`findAll` lọc `ACTIVE_ROLE_CODES`) (FR-002, FR-003)
- [ ] T021 [P] [US1] Chạy test `src/modules/sellers/controllers/sellers.controller.spec.ts`, `src/modules/identity/services/account.service.spec.ts`, `src/modules/identity/services/auth.service.spec.ts`, `src/common/guards/account-role-compatibility.spec.ts` và ghi kết quả
- [ ] T022 [US1] Thêm/chạy test xác nhận `POST /auth/register` bỏ hoặc từ chối `roleCode` thừa (`src/modules/identity/dto/register.dto.ts`, `tests/auth/auth-flow.spec.ts`) — giải quyết NEEDS CLARIFICATION của FR-006
- [ ] T023 [US1] Xác minh trên môi trường thật: token seller cũ không vượt quyền (`src/common/guards/jwt-auth.guard.ts`, `roles.guard.ts`)

---

## Phase 4: User Story 2 - Bán tài khoản TikTok (Priority: P1)

**Goal**: Lưới tài khoản, ảnh từng tài khoản. **Independent Test**: tạo 2 tài khoản + ảnh, xem danh mục.

- [ ] T024 [US2] Chốt thông tin công khai trên mỗi ô, yêu cầu ảnh và quy trình bàn giao với chủ dự án (FR-007, FR-008)
- [ ] T025 [US2] Rà `src/modules/catalog/controllers/catalog.controller.ts`, `services/catalog.service.ts`, `dto/product.dto.ts` (`imageUrls` cấp sản phẩm) — xác định có cần ảnh theo từng `InventoryItem`/biến thể
- [ ] T026 [P] [US2] Thiết kế API tải ảnh cho từng tài khoản TikTok (hợp đồng mới trong `specs/001-identity-catalog/contracts/catalog/` hoặc `002-.../inventory/` theo bảng ánh xạ, không viết trong mảng này)
- [ ] T027 [P] [US2] Rà `src/modules/inventory/services/inventory.service.ts` (`create`, `toAdminResponse`) — payload không lộ; chạy `src/modules/inventory/services/inventory.service.spec.ts`
- [ ] T028 [US2] Kiểm thử hiển thị lưới và chọn ô trên FE (`MMO_Shopping_FE`) sau khi triển khai

---

## Phase 5: User Story 3 - Buff tương tác (Priority: P1)

**Goal**: Campaign, yêu cầu, chống trùng mã, đổi trạng thái admin.

- [x] T029 [US3] Đối chiếu `src/modules/buff-tuong-tac/` (controller, service, entities `buff-campaign`, `buff-participant`, enums) tồn tại đúng như `contracts/business/buff-tuong-tac.md` mục 3–6
- [ ] T030 [P] [US3] Chạy `tests/buff-tuong-tac/campaign.spec.ts` (gồm “Admin processing requests”) trên DB thử
- [ ] T031 [P] [US3] Kiểm thử đồng thời: hai request cùng mã mở chỉ lưu một (unique index trong migration `src/database/migrations/1791600000000-ReshapeChungSucForInviteCodes.ts`)
- [ ] T032 [US3] Gọi `checkAndUpdateStatuses()` theo lịch hoặc ghi quyết định bỏ (nguồn: mục “Giới hạn đã kiểm tra” trong tài liệu nghiệp vụ)
- [ ] T033 [US3] Chốt chính sách tính tiền/gọi tools (FR-030) rồi triển khai `US-CS-NEXT-01..04` trong `src/modules/buff-tuong-tac/services/buff-tuong-tac.service.ts`
- [ ] T034 [US3] So sánh snapshot giá `joinCampaign` trước/sau khi tháo seller (plan giai đoạn 2)
- [x] T035 [US3] Cập nhật tên gọi cũ *Chung Sức* / *Bán tài nguyên* còn sót trong FE (`MMO_Shopping_FE/src/pages/chung-suc/`) — đã xóa trang; tên file `chungSuc*` còn lại giao Gemini (`MMO_Shopping_FE/docs/gemini-header-buff-tasks.md`, B2)
- [x] T060 [US3] Admin chọn dịch vụ từ danh sách nhà cung cấp: `GET /admin/campaigns/provider-services`, form `AdminBuffPackageModal.tsx`
- [x] T061 [US3] Giá theo hoa hồng (FR-031): `src/modules/buff-tuong-tac/buff-pricing.ts`, `GET`/`PATCH /admin/campaigns/pricing-settings`, cron `refreshPrices`, test `buff-package-config.spec.ts`; FE `AdminBuffPricingCard.tsx`
- [x] T062 [US3] `GET /campaigns/active` trả `pricePerThousand` cho khách chưa đăng nhập
- [ ] T063 [US3] Xác nhận `rate` của nhà cung cấp là giá cho 1.000 lượt; thử lưu cấu hình giá trên DB thật
- [ ] T064 [US3] Trang `/buff` của khách: xem giá không đăng nhập, đăng nhập khi gửi (giao Gemini, H1/H2/B1/B2)
- [ ] T065 [US3] Trừ ví khi tạo yêu cầu, hoàn tiền khi `FAILED`/`CANCELLED`/`PARTIAL_SUCCESS` — bắt buộc trước khi mở bán (US-BT-NEXT-02)

---

## Phase 6: User Story 4 - Tách mã voucher / mã mời / Hoàn Phí 247 (Priority: P1)

- [ ] T036 [P] [US4] Rà `src/modules/coupons/`, `src/modules/commerce/services/commerce.service.ts` (`getVoucherResult`) — voucher chỉ `SELLER` không áp cho khách (FR-018)
- [ ] T037 [P] [US4] Chạy `src/modules/cashback/services/cashback.service.spec.ts` và xác nhận `cashback.controller.ts` giữ `/cashback/referrals`, độc lập seller (FR-017)
- [ ] T038 [US4] Rà `grep -rn "SellerReferralCode" src` — chỉ còn trong `src/modules/sellers/` và migration (FR-016)
- [ ] T039 [US4] Kiểm tra FE bỏ nhãn/chọn seller nhưng giữ mã voucher, mã mời game, cashback referral

---

## Phase 7: User Story 5 - Giá không ưu đãi seller; nạp ví SePay (Priority: P2)

- [ ] T040 [P] [US5] Chạy `src/test/pricing/price-engine.service.spec.ts` và `src/modules/pricing/controllers/pricing.controller.spec.ts` (FR-015, FR-019)
- [ ] T041 [P] [US5] Chạy `tests/commerce/checkout.spec.ts`; xác nhận không nhận `sellerCode`/giá từ client (FR-020)
- [ ] T042 [P] [US5] Chạy `src/modules/finance/services/sepay-client.service.spec.ts` và `deposit.integration.spec.ts` với `TEST_DATABASE_URL` trỏ DB thử (FR-021, FR-022)
- [ ] T043 [US5] Truy vấn chỉ đọc: voucher có `SELLER`; xử lý theo quy tắc “không để danh sách rỗng nếu rỗng nghĩa là mọi người”
- [ ] T044 [US5] Kiểm chứng chuyển khoản SePay tiền thật (10.000đ) và giao diện `/wallet` trên trình duyệt thật (bản ghi SePay mục “Chưa kiểm chứng”)

---

## Phase 8: User Story 6 - Bảo vệ admin cuối và phân quyền quản trị (Priority: P1)

- [ ] T045 [US6] Thêm kiểm tra “không khoá/xoá/hạ quyền admin hoạt động cuối cùng” (có khoá/transaction để chịu đồng thời) trong `src/modules/identity/services/account.service.ts` (FR-023)
- [ ] T046 [P] [US6] Viết test đồng thời cho T045 trong `src/modules/identity/services/account.service.spec.ts` hoặc test tích hợp DB
- [ ] T047 [P] [US6] Rà `src/modules/analytics/controllers/analytics.controller.ts`: hiện chưa có `UseGuards`/`Roles` cấp class — thêm guard admin (FR-025) và test trong `tests/security/rbac.spec.ts`
- [ ] T048 [US6] Chạy `tests/security/rbac.spec.ts`, `tests/security/data-leak.spec.ts`

---

## Phase 9: User Story 7 - Chuyển dữ liệu seller có kiểm soát (Priority: P3)

- [ ] T049 [US7] Kiểm kê DB chỉ đọc: migration đã áp dụng, account theo role, profile/code/click, cột seller trong orders/profit (không đưa payload/secret vào báo cáo)
- [ ] T050 [US7] Rà consumer ngoài workspace, log truy cập endpoint seller, session/token seller trước khi định lịch gỡ API
- [ ] T051 [US7] Backup và thử khôi phục trên môi trường thử
- [ ] T052 [US7] Viết migration mới trong `src/database/migrations/` chuyển account `SELLER` → `USER` (giữ ID, ví, đơn, cashback; không hạ chủ shop; không `synchronize`)
- [ ] T053 [US7] Thu hồi/làm mới `AuthSession` bị ảnh hưởng (`src/modules/identity/entities/auth-session.entity.ts`)
- [ ] T054 [US7] Kiểm thử migration up/down/up và đối soát trước/sau (account, đơn, ledger, số dư, tồn kho, yêu cầu Buff tương tác)
- [ ] T055 [US7] Sau hết giai đoạn chuyển tiếp: đề xuất migration archive/drop riêng; khi gỡ route seller kiểm tra 404 thay vì 410

---

## Phase 10: Polish & Cross-Cutting

- [ ] T056 [P] Dọn FE: gỡ `sellersAPI`, kiểu seller, `SellerDashboardPage` (nếu còn) sau khi rà consumer; form/filter account chỉ `USER`/`ADMIN` (FR-029)
- [ ] T057 [P] Đồng bộ hướng dẫn tạo admin/seed (`scripts/seed-admin.js`, `scripts/seed-roles.js`), không dùng tài khoản demo seller
- [ ] T058 Chạy lại `npm run build`, `npm run lint`, `npm test -- --runInBand` và ghi kết quả vào `history/changes/`
- [ ] T059 Chạy lại `node scripts/check-specs-links.mjs specs/004-single-owner-shop`

## Dependencies & Execution Order

- Phase 1 → Phase 2 → các Phase 3–9 (US1 trước US6/US7; US7 chỉ bắt đầu sau T049–T051)
- T033 phụ thuộc T016; T052 phụ thuộc T043, T049, T051
