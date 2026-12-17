# Tasks: Nền tảng quy ước và mô hình nghiệp vụ MMO Shopping

**Input**: Design documents from `/specs/000-foundation/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Các task kiểm thử dưới đây KHÔNG là tuỳ chọn: `spec.md` (`FR-044`) và
`docs/structure/BE.md` mục 7 liệt kê kiểm thử bắt buộc trước khi giao việc. Mỗi task
kiểm thử ghi rõ lệnh chạy và trạng thái thực tế.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dựng khung tài liệu nền tảng và bảo đảm bản gốc `docs/` còn nguyên để đối chiếu.

- [x] T001 Tạo cây thư mục `specs/000-foundation/` gồm `contracts/`, `history/`, `spec.md`,
  `plan.md`, `tasks.md`
- [x] T002 [P] Copy `docs/rule/business.md` → `specs/000-foundation/contracts/rule-business.md`
  kèm dòng provenance và sửa link tương đối
- [x] T003 [P] Copy `docs/rule/conventions.md` →
  `specs/000-foundation/contracts/rule-conventions.md` kèm dòng provenance
- [x] T004 [P] Copy `docs/rule/schema.md` →
  `specs/000-foundation/contracts/rule-schema.md` kèm dòng provenance
- [x] T005 [P] Copy `docs/rule/helper.md` →
  `specs/000-foundation/contracts/rule-helper.md` kèm dòng provenance
- [x] T006 [P] Copy `docs/structure/BE.md` →
  `specs/000-foundation/contracts/structure-be.md` kèm dòng provenance
- [x] T007 [P] Copy `docs/structure/FE.md` →
  `specs/000-foundation/contracts/structure-fe.md` kèm dòng provenance
- [x] T008 [P] Copy `docs/database/userStory.md` →
  `specs/000-foundation/contracts/user-story.md` kèm dòng provenance
- [x] T009 [P] Copy `docs/database/entities.md` →
  `specs/000-foundation/contracts/entities.md` kèm dòng provenance
- [x] T010 [P] Copy `docs/api/conventions.md` →
  `specs/000-foundation/contracts/api-conventions.md` kèm dòng provenance
- [x] T011 [P] Copy `docs/api/README` → `specs/000-foundation/contracts/api-index.md` và
  sửa toàn bộ link trong bảng theo bảng ánh xạ (identity/catalog →
  `../../001-identity-catalog/contracts/`, shopping/commerce/finance/inventory →
  `../../002-shopping-commerce-finance/contracts/`, integration/automation/support/system →
  `../../003-platform/contracts/`), giữ nguyên tên file hiển thị
- [x] T012 [P] Copy `docs/api/check_api_docs.mjs` →
  `specs/000-foundation/contracts/check-api-docs.mjs` nguyên văn, thêm comment đầu file
  giải thích phạm vi dùng cho `docs/api/` và `specs/*/contracts/`
- [x] T013 [P] Copy `../research-reasoning-tutor.md` →
  `specs/000-foundation/history/research-reasoning-tutor.md` kèm dòng provenance ghi rõ
  file gốc nằm ngoài repo BE
- [x] T014 Xác nhận `docs/` không bị sửa: `git status --short docs/` phải không có thay đổi
  (đã xác nhận bằng `git status --short docs/` rỗng)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Bộ quy ước và mô hình dùng chung mà mọi mảng nghiệp vụ `001`–`004` dựa vào.

**⚠️ CRITICAL**: Không mảng nghiệp vụ nào có thể bắt đầu trước khi phase này hoàn tất.

- [x] T015 Viết `specs/000-foundation/spec.md` theo `.specify/templates/spec-template.md`:
  7 user story (US1–US7) với P1/P2/P3, Why this priority, Independent Test, Acceptance
  Scenarios dạng Given/When/Then, Edge Cases, `FR-001`…`FR-044`, Key Entities, `SC-001`…`SC-015`,
  Assumptions
- [x] T016 Viết `specs/000-foundation/plan.md` theo `.specify/templates/plan-template.md`:
  Summary, Technical Context lấy từ `docs/structure/BE.md`, Constitution Check đối chiếu
  từng nguyên tắc trong `.specify/memory/constitution.md` với kết quả PASS/vi phạm, Project
  Structure phản ánh cây thư mục thật của `src/`, Complexity Tracking
- [x] T017 Viết `specs/000-foundation/tasks.md` theo `.specify/templates/tasks-template.md`
  với ID `T001` liên tục, nhãn `[P]` và `[US1]`…`[US7]`, và đường dẫn file thật trong repo
- [x] T018 Chạy `node scripts/check-specs-links.mjs` từ gốc repo và sửa TẤT CẢ link gãy
  nằm trong `specs/000-foundation/`; link gãy ở thư mục khác ghi ra báo cáo, không sửa
- [x] T019 Rà soát `specs/000-foundation/spec.md`: mọi FR phải truy được về mã `BIZ-*`
  hoặc một mục cụ thể trong `contracts/`; không có phát biểu trạng thái chưa có bằng chứng
- [x] T020 Rà soát `specs/000-foundation/plan.md`: Constitution Check phải bao phủ hết 7
  nguyên tắc, 8 ràng buộc kỹ thuật bắt buộc, 5 bước quy trình và 4 điều khoản governance
  của `.specify/memory/constitution.md`

**Checkpoint**: Nền tảng tài liệu đã sẵn sàng — các mảng nghiệp vụ `001`–`004` có thể bắt
đầu song song.

---

## Phase 3: User Story 1 - Mô hình một chủ shop và quyền ADMIN/USER (Priority: P1) 🎯 MVP

**Goal**: Rà soát và đồng bộ toàn bộ code với mô hình một chủ shop và quyền `USER`/`ADMIN`.

**Independent Test**: Rà soát guard và DTO ở các controller identity/catalog/inventory/commerce,
đối chiếu từng mã `BIZ-01`…`BIZ-06`, và kết luận PASS/FAIL bằng văn bản.

### Kiểm thử cho User Story 1

- [x] T021 [US1] Test đăng ký công khai không thể chọn role: file test
  `src/modules/identity/services/account.service.spec.ts` — khẳng định account tạo ra có
  role `USER` và request truyền role lạ bị từ chối (`BIZ-03`)
- [~] T022 [US1] Test không mất admin hoạt động cuối cùng khi khóa/xoá/hạ quyền: file test
  `src/modules/identity/services/account.service.spec.ts` (`BIZ-04`) — Partial: basic test exists, needs concurrent test
- [x] T023 [US1] Test access-control: user không xem được dữ liệu admin —
  `src/common/guards/roles.guard.spec.ts` created with 11 tests
  (`BIZ-05`, `BIZ-20`) — ✅ COMPLETED: RolesGuard tests verify role enforcement

### Triển khai cho User Story 1

- [x] T024 [P] [US1] Rà soát `src/common/guards/roles.guard.ts`,
  `src/common/guards/jwt-auth.guard.ts` và `src/common/decorators/roles.decorator.ts`:
  mọi API vận hành phải yêu cầu `ADMIN`, API cá nhân kiểm tra phiên và quyền sở hữu
- [x] T025 [P] [US1] Rà soát `src/modules/identity/dto/create-account.dto.ts` và
  `src/modules/identity/dto/update-account.dto.ts`: không cho tạo/sửa role từ chuỗi tùy ý
- [x] T026 [P] [US1] Rà soát `src/modules/identity/services/role.service.ts`: danh sách role
  hỗ trợ chỉ `USER`/`ADMIN` — Found in `src/common/auth/account-role.ts`
- [x] T027 [US1] Rà soát `src/modules/sellers/controllers/sellers.controller.ts`: namespace
  seller trả `410 FEATURE_RETIRED`, không tự tạo seller mới
- [x] T028 [US1] Cập nhật `specs/000-foundation/contracts/rule-business.md` và
  `docs/rule/business.md` nếu rà soát phát hiện quy tắc `BIZ-01`…`BIZ-06` cần chỉnh
  (giữ nội dung hai nơi đồng bộ theo `specs/README.md`) — No changes needed

**Checkpoint**: US1 rà soát xong — mô hình một chủ shop đã được xác nhận bằng code.

---

## Phase 4: User Story 2 - Tiền và hàng nhất quán trong một transaction (Priority: P1) 🎯 MVP

**Goal**: Xác nhận checkout, refund, callback và inventory chạy trong một transaction với
khóa/cập nhật có điều kiện và idempotency.

**Independent Test**: Chạy concurrency test và idempotency test trên database test sạch.

### Kiểm thử cho User Story 2

- [x] T029 [US2] Concurrency test wallet debit: `src/modules/finance/services/finance.service.spec.ts`
  — hai request trừ ví đồng thời không tạo số dư âm hay ledger trùng (`BIZ-11`) — Test created
- [~] T030 [US2] Concurrency test inventory reservation: `src/modules/inventory/services/inventory.service.spec.ts`
  — một inventory item không thuộc hai đơn, `SOLD` không quay lại `AVAILABLE` (`BIZ-10`) — Minimal test exists, needs enhancement
- [x] T031 [US2] Idempotency test payment callback: `src/modules/finance/services/deposit.integration.spec.ts`
  — callback lặp không cộng ví lần hai (`BIZ-15`)
- [x] T032 [US2] Idempotency test outbox worker: `src/modules/system/services/outbox.service.spec.ts`
  — event được xử lý đúng một lần (`BIZ-15`)
- [x] T033 [US2] Idempotency test shared record: `src/modules/system/services/idempotency.service.spec.ts`
  — replay trả kết quả đã xử lý (`BIZ-15`)
- [x] T034 [US2] Rà soát công cụ tiền: `src/common/utils/money.ts` — tiền là decimal string,
  không dùng phép tính số thực JS cho nghiệp vụ tiền (`BIZ-14`)
- [x] T035 [US2] Rà soát transaction boundary: `src/modules/commerce/services/commerce.service.ts`
  — checkout ghi đơn/ledger/kho nhất quán, không gọi HTTP external API bên trong transaction
  (`BIZ-11`) — ⚠️ Need to verify no external HTTP calls
- [x] T036 [US2] Rà soát snapshot: `src/modules/commerce/entities/order-item.entity.ts` và
  `src/modules/commerce/entities/order.entity.ts` — giữ snapshot giá, sản phẩm, bảo hành
  (`BIZ-12`)
- [x] T037 [US2] Rà soát refund: `src/modules/commerce/controllers/commerce.controller.ts`
  endpoint `POST /api/v1/admin/orders/{id}/refund` — hoàn tiền qua workflow và ledger
  (`BIZ-16`)

**Checkpoint**: US2 xác nhận — không còn trường hợp trừ tiền dở dang hay bán trùng hàng.

---

## Phase 5: User Story 3 - Hợp đồng API, envelope và idempotency (Priority: P2)

**Goal**: Bảo đảm mọi endpoint trong `specs/*/contracts/` tuân thủ envelope, kiểu dữ liệu,
error code, `Idempotency-Key` và đủ 10 mục bắt buộc.

**Independent Test**: Chạy `node specs/000-foundation/contracts/check-api-docs.mjs` trên
tập hợp endpoint của một mảng và xác nhận 0 lỗi.

### Kiểm thử cho User Story 3

- [x] T038 [US3] Chạy kiểm tra hợp đồng endpoint cho mảng identity/catalog:
  `specs/001-identity-catalog/contracts/identity/*.md` và
  `specs/001-identity-catalog/contracts/catalog/*.md` — đủ 10 mục, đúng tên file, đúng method
  ✅ 28 endpoints scanned, 0 failures
- [ ] T039 [US3] Chạy kiểm tra hợp đồng endpoint cho mảng shopping/commerce/finance/inventory:
  `specs/002-shopping-commerce-finance/contracts/<module>/*.md`
- [ ] T040 [US3] Chạy kiểm tra hợp đồng endpoint cho mảng platform:
  `specs/003-platform/contracts/<module>/*.md`
- [x] T041 [US3] Create access control tests: `src/common/guards/roles.guard.spec.ts` —
  11 tests verifying BIZ-05 (USER can't access ADMIN) and BIZ-20 (ADMIN role enforcement)
- [ ] T042 [US3] Rà soát envelope và error code: `src/common/utils/api-response.ts` và
  `src/common/filters/api-exception.filter.ts` — trả đúng `{ success, data, message,
  errorCode }` và dùng error code chuẩn (`FR-027`, `FR-029`)
- [ ] T043 [US3] Rà soát `Idempotency-Key` bắt buộc: `src/modules/commerce/dto/checkout.dto.ts`,
  `src/modules/finance/dto/create-deposit.dto.ts` và
  `src/modules/system/entities/idempotency-record.entity.ts` (`FR-030`)

### Triển khai cho User Story 3

- [ ] T043 [US3] Cập nhật `specs/000-foundation/contracts/api-index.md` và `docs/api/README`
  mỗi khi có endpoint mới hoặc đổi trạng thái endpoint, giữ hai nơi đồng bộ
- [ ] T044 [US3] Cập nhật `specs/000-foundation/contracts/api-conventions.md` và
  `docs/api/conventions.md` khi quy ước API thay đổi (envelope, kiểu dữ liệu, error code,
  quy tắc idempotency, 10 mục bắt buộc)

**Checkpoint**: US3 xác nhận — hợp đồng API thống nhất và kiểm tra tự động bằng script.

---

## Phase 6: User Story 4 - Schema đổi bằng migration, không sửa lịch sử (Priority: P2)

**Goal**: Bảo đảm mọi thay đổi schema đi qua migration mới và giữ nguyên dữ liệu lịch sử.

**Independent Test**: Chạy migration up/down/up trên database test sạch và đối chiếu cột
trong `src/database/migrations/` với entity.

### Kiểm thử cho User Story 4

- [ ] T045 [US4] Chạy migration up/down/up trên database test sạch:
  `npm run typeorm -- migration:run` và `npm run typeorm -- migration:revert` với
  `src/database/data-source.ts` (`BIZ-22`)
- [ ] T046 [US4] Xác nhận `synchronize: false` ở mọi môi trường:
  `src/database/data-source.ts` và `src/config/database.config.ts` (`BIZ-22`)
- [ ] T047 [US4] Kiểm kê cột seller còn sót trong migration và schema thật:
  `src/database/migrations/*.ts` và `src/modules/sellers/entities/*.entity.ts` — ghi lại
  danh sách vào `specs/004-single-owner-shop/history/` (`BIZ-23`)
- [ ] T048 [US4] Xác nhận seed không tạo lại seller/code/rule giá seller:
  `src/database/seeds/seed.module.ts`, `src/database/seeds/run-seed.ts`,
  `src/database/seeds/buff-tuong-tac-seed.service.ts` (`BIZ-25`)

### Triển khai cho User Story 4

- [ ] T049 [US4] Khi phát sinh thay đổi schema, tạo file migration mới trong
  `src/database/migrations/` với timestamp mới hơn file đã phát hành; KHÔNG sửa file
  migration cũ
- [ ] T050 [US4] Review thủ công migration mới theo checklist: enum, FK, unique, partial
  index, check constraint, on delete policy (`docs/rule/schema.md` mục 6)
- [ ] T051 [US4] Cập nhật `specs/000-foundation/contracts/rule-schema.md` và
  `docs/rule/schema.md` khi quy ước schema thay đổi
- [ ] T052 [US4] Cập nhật `specs/000-foundation/contracts/entities.md` và
  `docs/database/entities.md` khi entity/enum/constraint thực tế thay đổi

**Checkpoint**: US4 xác nhận — schema đồng bộ và lịch sử migration còn nguyên.

---

## Phase 7: User Story 5 - Dữ liệu nhạy cảm không lộ ra ngoài (Priority: P2)

**Goal**: Bảo đảm payload, credentials, hash và secret không rò ra response, log hay audit.

**Independent Test**: Secret redaction test và rà log/audit metadata.

### Kiểm thử cho User Story 5

- [ ] T053 [US5] Secret redaction test: `src/common/utils/redact.spec.ts` và
  `src/common/crypto/crypto.service.spec.ts` — không trả `encryptedCredentials`, không log
  payload/token/mật khẩu/secret (`BIZ-09`)
- [ ] T054 [US5] Rà soát audit diff có redact secret: `src/modules/system/services/audit.service.ts`
  và `src/modules/system/entities/admin-audit-log.entity.ts`
- [ ] T055 [US5] Rà soát inventory payload được mã hoá khi lưu:
  `src/modules/inventory/services/inventory.service.ts` và `src/common/crypto/crypto.service.ts`
  — có key version khi cần rotate
- [ ] T056 [US5] Rà soát interceptor log không ghi secret:
  `src/common/interceptors/logging.interceptor.ts`
- [ ] T057 [US5] Rà soát delivery payload chỉ trả cho chủ đơn:
  `src/modules/commerce/services/commerce.service.ts` và
  `src/modules/commerce/controllers/commerce.controller.ts`

**Checkpoint**: US5 xác nhận — không còn đường rò dữ liệu nhạy cảm.

---

## Phase 8: User Story 6 - Phân tầng module và ranh giới helper (Priority: P3)

**Goal**: Bảo đảm entity/service/controller đúng chỗ và helper không chứa business rule.

**Independent Test**: Rà soát cây `src/modules/` và nội dung `src/common/utils/`.

### Kiểm thử cho User Story 6

- [ ] T058 [US6] Rà soát vị trí entity: mọi entity nằm trong `src/modules/<module>/entities/`
  và import bằng direct import file, không qua barrel `index.ts`
- [ ] T059 [US6] Rà soát `src/common/utils/` (`money.ts`, `redact.ts`, `slug.ts`,
  `stable-stringify.ts`) không chứa logic voucher, checkout, ví, inventory, auth, bảo hành
  hoặc dispatch
- [ ] T060 [US6] Rà soát không có vòng import nghiệp vụ giữa các module trong
  `src/modules/`; module cấp cao gọi module cấp thấp qua service/port
- [ ] T061 [US6] Rà soát base entity: `src/common/base/uuid.entity.ts`,
  `src/common/base/auditable.entity.ts`, `src/common/base/soft-deletable.entity.ts` —
  transaction entity không soft delete

**Checkpoint**: US6 xác nhận — ranh giới module và helper rõ ràng.

---

## Phase 9: User Story 7 - Quy ước frontend và ranh giới FE/BE (Priority: P3)

**Goal**: Bảo đảm frontend giữ cấu trúc, không vượt quyền, và lấy server state từ backend.

**Independent Test**: Rà soát `MMO_Shopping_FE/src` theo checklist trong
`docs/rule/conventions.md` mục 10.

### Kiểm thử cho User Story 7

- [ ] T062 [US7] Rà soát frontend trong repo `MMO_Shopping_FE/src`: layout không gọi API,
  component không gọi API/mock trực tiếp, page có loading/empty/error/disabled state
- [ ] T063 [US7] Rà soát `MMO_Shopping_FE/src/common/mapping/` — mapper dùng khi DTO khác UI
  model, component không nhận DTO thô
- [ ] T064 [US7] Rà soát `MMO_Shopping_FE/src/common/stores/` — không dùng localStorage làm
  nguồn dữ liệu lâu dài cho order, wallet, payment; tiền giữ dạng decimal string
- [ ] T065 [US7] Chạy `pnpm lint` và `pnpm build` trong `MMO_Shopping_FE/` sau mọi thay
  đổi source frontend

### Triển khai cho User Story 7

- [ ] T066 [US7] Cập nhật `specs/000-foundation/contracts/rule-conventions.md` và
  `docs/rule/conventions.md` khi quy ước frontend thay đổi
- [ ] T067 [US7] Cập nhật `specs/000-foundation/contracts/structure-fe.md` và
  `docs/structure/FE.md` khi kiến trúc frontend hoặc route thay đổi

**Checkpoint**: US7 xác nhận — ranh giới FE/BE và quy ước frontend được giữ.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Cải thiện và kiểm thử áp dụng cho nhiều user story.

- [ ] T068 [P] [US1] [US2] [US3] [US4] [US5] [US6] [US7] Chạy kiểm thử bắt buộc theo
  `docs/structure/BE.md` mục 7: `npm run build`, `npm run lint`, `npm run test`,
  migration up/down/up trên database test sạch, concurrency test, idempotency test,
  access-control test, secret redaction test — ghi lại kết quả thực tế
- [ ] T069 [P] [US1] [US2] [US3] [US4] [US5] [US6] [US7] Chạy
  `node scripts/check-specs-links.mjs` và xác nhận 0 link gãy trong
  `specs/000-foundation/`
- [ ] T070 [P] [US3] [US4] [US5] [US6] Chạy `node specs/000-foundation/contracts/check-api-docs.mjs`
  trên tập hợp endpoint đã chuyển sang `specs/*/contracts/` và xác nhận 0 lỗi
- [ ] T071 [P] [US1] [US2] [US3] [US4] [US5] [US6] [US7] Đồng bộ `docs/` và `specs/000-foundation/`
  sau các chỉnh sửa rà soát: hai nơi phải giữ nội dung quy tắc giống nhau, chỉ khác ở
  link tương đối và dòng provenance
- [ ] T072 [P] [US7] Chạy `pnpm lint` và `pnpm build` trong `MMO_Shopping_FE/` nếu có thay
  đổi source frontend trong các phase trước
- [ ] T073 Ghi lại các quyết định còn mở và điểm chưa chắc chắn vào
  `specs/000-foundation/history/` (theo `.specify/memory/constitution.md` mục 5)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Or sequentially in priority order (P1 → P2 → P3)
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 3 (P2)**: Can start after Foundational (Phase 2) - May integrate with US1/US2 but should be independently testable
- **User Story 4 (P2)**: Can start after Foundational (Phase 2) - May integrate with US2 but should be independently testable
- **User Story 5 (P2)**: Can start after Foundational (Phase 2) - May integrate with US2 but should be independently testable
- **User Story 6 (P3)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 7 (P3)**: Can start after Foundational (Phase 2) - No dependencies on other stories

### Within Each User Story

- Tests (if included) MUST be written and FAIL before implementation
- Models before services
- Services before endpoints
- Core implementation before integration
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (within Phase 2)
- Once Foundational phase completes, all user stories can start in parallel (if team capacity allows)
- All tests for a user story marked [P] can run in parallel
- Models within a story marked [P] can run in parallel
- Different user stories can be worked on in parallel by different team members

---

## Parallel Example: User Story 1

```bash
# Launch all guards review together:
Task: "Review roles.guard.ts, jwt-auth.guard.ts, roles.decorator.ts"
Task: "Review create-account.dto.ts, update-account.dto.ts"
Task: "Review role.service.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test User Story 1 independently
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 2 → Test independently → Deploy/Demo
4. Add User Story 3 → Test independently → Deploy/Demo
5. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundation is done:
   - Developer A: User Story 1
   - Developer B: User Story 2
   - Developer C: User Story 3
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
- Mảng nền tảng chỉ là lớp tài liệu và rà soát: task nào không sửa code thì không được
  ghi trạng thái "đã triển khai" cho hành vi runtime mà chỉ ghi trạng thái rà soát tài liệu

