# Tasks: Identity và Catalog

**Input**: Design documents from `/specs/001-identity-catalog/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), contracts/

**Tests**: Các task kiểm thử trỏ tới spec Jest có thật trong `src/modules/`. Trạng thái `[ ]`
nghĩa là chưa chạy/rà soát trong đợt chuẩn hoá tài liệu này.

**Organization**: Tasks được nhóm theo user story trong [spec.md](spec.md).

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Copy hợp đồng từ `docs/api/` sang `specs/001-identity-catalog/contracts/`, chỉ
sửa link tương đối; `docs/` giữ nguyên.

- [x] T001 Tạo `specs/001-identity-catalog/contracts/identity/` và `contracts/catalog/`
- [x] T002 [P] Copy 12 file `docs/api/identity/*.md` →
  `specs/001-identity-catalog/contracts/identity/` (giữ tên file), sửa link tới
  conventions/entities/userStory/changes/plan theo bảng ánh xạ
- [x] T003 [P] Copy 16 file `docs/api/catalog/*.md` →
  `specs/001-identity-catalog/contracts/catalog/` (giữ tên file), sửa link tương đối
- [x] T004 Xác nhận `git status --short docs/` rỗng (không sửa/xoá file nào trong `docs/`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Đặc tả, kế hoạch và kiểm tra link của mảng.

- [x] T005 Viết `specs/001-identity-catalog/spec.md` (6 user story, 32 FR, 8 SC)
- [x] T006 Viết `specs/001-identity-catalog/plan.md` kèm Constitution Check
- [x] T007 Viết `specs/001-identity-catalog/tasks.md` (file này)
- [x] T008 Chạy `node scripts/check-specs-links.mjs specs/001-identity-catalog` và sửa link gãy
  trong phạm vi mảng
- [ ] T009 Chạy `npm run build` và `npm run lint` ở gốc repo để xác nhận baseline trước khi
  rà soát user story
- [ ] T010 Chạy `node specs/000-foundation/contracts/check-api-docs.mjs` (nếu script chấp
  nhận đường dẫn specs) để kiểm tra 10 mục bắt buộc của 28 file hợp đồng

**Checkpoint**: Có spec/plan/tasks và link không gãy — có thể rà soát từng user story.

---

## Phase 3: User Story 1 - Đăng ký và đăng nhập (Priority: P1)

**Goal**: Đăng ký tạo `USER` + Cart + Wallet VND; đăng nhập trả tokens.

**Independent Test**: `auth.service.spec.ts` + gọi tay register/login.

- [ ] T011 [P] [US1] Chạy `npx jest src/modules/identity/services/auth.service.spec.ts`
- [ ] T012 [P] [US1] Rà soát `src/modules/identity/dto/register.dto.ts` và
  `src/modules/identity/dto/login.dto.ts` so với body trong
  [register](contracts/identity/POST_register.md) và [login](contracts/identity/POST_login.md)
  (không có trường `role`)
- [ ] T013 [US1] Rà soát `register` trong `src/modules/identity/services/auth.service.ts`:
  Account + Cart + Wallet VND trong cùng transaction, `409 EMAIL_ALREADY_EXISTS` (FR-001..003)
- [ ] T014 [US1] Rà soát `login` trong `auth.service.ts`: tạo `AuthSession`, cập nhật
  `lastLoginAt`, không trả `passwordHash` (FR-004, FR-005)
- [ ] T015 [US1] Làm rõ chuẩn hoá email hoa/thường (xem Edge Cases trong spec.md)

---

## Phase 4: User Story 2 - Refresh, logout và thông tin phiên (Priority: P1)

**Goal**: Rotate refresh token, phát hiện reuse, logout, logout-all, me.

**Independent Test**: `auth.service.spec.ts` + kịch bản reuse thủ công.

- [ ] T016 [P] [US2] Rà soát `src/modules/identity/dto/refresh.dto.ts` và `logout.dto.ts`
  so với [refresh](contracts/identity/POST_refresh.md) và [logout](contracts/identity/POST_logout.md)
- [ ] T017 [US2] Rà soát `src/modules/identity/entities/auth-session.entity.ts` và logic
  refresh trong `auth.service.ts` (hash token, rotate, `reuseDetectedAt`, revoke token
  family — FR-006, FR-007)
- [ ] T018 [US2] Rà soát logout và logout-all trong `auth.service.ts` và route
  `src/modules/identity/controllers/auth.controller.ts` (FR-008, FR-009)
- [ ] T019 [US2] Rà soát `GET /auth/me` ([me](contracts/identity/GET_me.md)) không lộ hash (FR-010)
- [ ] T020 [US2] Làm rõ hành vi `refreshToken?` tuỳ chọn của logout (xem Edge Cases)

---

## Phase 5: User Story 3 - Admin quản lý account và role (Priority: P2)

**Goal**: CRUD account và danh sách role với role đích `USER`/`ADMIN`.

**Independent Test**: `account.service.spec.ts` + thử `SELLER` và token `USER`.

- [ ] T021 [P] [US3] Chạy `npx jest src/modules/identity/services/account.service.spec.ts`
- [ ] T022 [P] [US3] Rà soát `create-account.dto.ts`, `update-account.dto.ts`,
  `query-account.dto.ts` so với [create](contracts/identity/POST_admin_accounts.md),
  [update](contracts/identity/PATCH_admin_accounts_id.md), [list](contracts/identity/GET_admin_accounts.md)
- [ ] T023 [US3] Rà soát `account.service.ts` và `role.service.ts`: từ chối `SELLER`/role lạ
  bằng HTTP 400, `RoleService.findAll()` chỉ `USER`/`ADMIN` (FR-013, FR-017)
- [ ] T024 [US3] Rà soát guard `ADMIN` trên `admin-account.controller.ts` và
  `admin-role.controller.ts` (FR-011)
- [ ] T025 [US3] Xác minh việc bảo vệ admin hoạt động cuối cùng trong `account.service.ts`
  (nguồn ghi "chưa triển khai"; xem FR-014) và ghi quyết định vào tài liệu nếu cần
- [ ] T026 [US3] Xác minh chính sách session/token sau khi đổi role (`BIZ-24`)

---

## Phase 6: User Story 4 - Khách duyệt category và sản phẩm (Priority: P1)

**Goal**: API public chỉ trả dữ liệu `ACTIVE`, chưa xoá mềm, còn khả năng bán.

**Independent Test**: `catalog.service.spec.ts` + gọi `GET /products` với dữ liệu hỗn hợp.

- [ ] T027 [P] [US4] Chạy `npx jest src/modules/catalog/services/catalog.service.spec.ts`
- [ ] T028 [P] [US4] Rà soát `src/modules/catalog/dto/query-product.dto.ts` và
  `query-category.dto.ts` so với [products](contracts/catalog/GET_products.md) và
  [categories](contracts/catalog/GET_categories.md)
- [ ] T029 [US4] Rà soát `src/modules/catalog/services/catalog-query.service.ts`: lọc
  `ACTIVE`, chưa soft delete, `inStock`, `minPrice`/`maxPrice`, `availableQuantity`
  (FR-019..023)
- [ ] T030 [US4] Rà soát route public trong `src/modules/catalog/controllers/catalog.controller.ts`
  (không guard) và shape response của [chi tiết](contracts/catalog/GET_products_id.md)
- [ ] T031 [US4] Làm rõ ràng buộc variant fulfillment `AUTO` trong danh sách (FR-021)

---

## Phase 7: User Story 5 - Admin quản lý category (Priority: P2)

**Goal**: CRUD category có audit; xoá mềm theo ràng buộc.

**Independent Test**: `catalog.service.spec.ts` + gọi tay admin category.

- [ ] T032 [P] [US5] Rà soát `src/modules/catalog/dto/category.dto.ts` so với
  [create](contracts/catalog/POST_admin_categories.md) và [update](contracts/catalog/PATCH_admin_categories_id.md)
- [ ] T033 [US5] Rà soát category trong `src/modules/catalog/services/catalog.service.ts`
  (slug, `parentId`, soft delete, ghi `AdminAuditLog` qua `AuditService` — FR-025..027)
- [ ] T034 [US5] Rà soát guard `ADMIN` trên category route trong
  `src/modules/catalog/controllers/admin-catalog.controller.ts`
- [ ] T035 [US5] Làm rõ điều kiện chặn xoá category (xem US5 scenario 3)

---

## Phase 8: User Story 6 - Admin quản lý product và variant (Priority: P2)

**Goal**: CRUD product/variant có audit, soft delete không phá snapshot đơn cũ.

**Independent Test**: `catalog.service.spec.ts` + gọi tay tạo product/variant.

- [ ] T036 [P] [US6] Rà soát `src/modules/catalog/dto/product.dto.ts` và `variant.dto.ts`
  so với [create product](contracts/catalog/POST_admin_products.md),
  [update product](contracts/catalog/PATCH_admin_products_id.md),
  [create variant](contracts/catalog/POST_admin_products_id_variants.md),
  [update variant](contracts/catalog/PATCH_admin_variants_id.md)
- [ ] T037 [US6] Rà soát product trong `catalog.service.ts`: `categoryIds`,
  `primaryCategoryId`, transaction khi tạo/sửa, `AdminAuditLog` (FR-028, FR-032)
- [ ] T038 [US6] Rà soát variant trong `catalog.service.ts` và
  `src/modules/catalog/entities/product-variant.entity.ts`: `sku` duy nhất, `price`
  decimal, soft delete không ảnh hưởng snapshot đơn (FR-029)
- [ ] T039 [US6] Rà soát route admin product/variant trong `admin-catalog.controller.ts`
  (guard `ADMIN`, FR-024)
- [ ] T040 [US6] Kiểm tra product bị xoá mềm không còn xuất hiện ở `GET /products` (SC-005)

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T041 [P] Chạy lại `node scripts/check-specs-links.mjs specs/001-identity-catalog` sau
  khi `002-shopping-commerce-finance`, `003-platform`, `004-single-owner-shop` hoàn thành
  để xác nhận link chéo mảng không còn gãy
- [ ] T042 Giải quyết hoặc ghi quyết định cho mọi `[NEEDS CLARIFICATION]` trong `spec.md`
  (ghi vào `specs/001-identity-catalog/history/` theo hiến pháp mục 5)
- [ ] T043 Chạy `npm run build`, `npm run lint`, `npm run test` toàn repo

---

## Dependencies & Execution Order

- **Setup (Phase 1)** → **Foundational (Phase 2)** → các user story.
- US1 và US2 (P1) là nền cho US3 (cần token `ADMIN`); US4 (P1) độc lập; US5 trước US6
  (product gán category); US3, US5, US6 đều cần guard `ADMIN` từ US1/US2.
- Task [P] trong cùng phase có thể chạy song song.

## Notes

- Mảng này là lớp tài liệu và rà soát: không đánh dấu hoàn thành task rà soát/kiểm thử khi
  chưa chạy hoặc đọc code thật (BIZ-28).
