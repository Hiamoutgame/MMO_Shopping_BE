# Tasks: Nền tảng vận hành — endpoint tools, Buff tương tác, hỗ trợ và quản trị hệ thống

**Input**: Design documents from `/specs/003-platform/`

**Prerequisites**: plan.md, spec.md, contracts/

**Tests**: Các task kiểm thử bám yêu cầu của hiến pháp (idempotency, access-control, redaction). Task ở trạng thái `[ ]` là chưa thực hiện; không ghi "đã chạy" khi chưa chạy.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Tạo cây `specs/003-platform/` gồm `contracts/{integration,automation,support,system}/`, `history/`
- [x] T002 [P] Copy 7 file `docs/api/integration/*.md` → `specs/003-platform/contracts/integration/`, sửa link tương đối
- [x] T003 [P] Copy 8 file `docs/api/automation/*.md` → `specs/003-platform/contracts/automation/`, sửa link tương đối
- [x] T004 [P] Copy 15 file `docs/api/support/*.md` → `specs/003-platform/contracts/support/`, sửa link tương đối
- [x] T005 [P] Copy 3 file `docs/api/system/*.md` → `specs/003-platform/contracts/system/`, sửa link tương đối
- [x] T006 Xác nhận `git status --short docs/` rỗng (docs/ giữ nguyên)

---

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T007 Viết `specs/003-platform/spec.md`
- [x] T008 Viết `specs/003-platform/plan.md`
- [x] T009 Viết `specs/003-platform/tasks.md`
- [x] T010 Chạy `node scripts/check-specs-links.mjs specs/003-platform`, sửa link gãy trong phạm vi
- [ ] T011 Chốt các điểm `[NEEDS CLARIFICATION]` trong `spec.md` (callback endpoint lạ, callback muộn, bảng chuyển trạng thái ticket/claim, quan hệ `support-code-requests` với `src/modules/buff-tuong-tac/`)

---

## Phase 3: User Story 1 - Endpoint tools (Priority: P1)

**Goal**: CRUD endpoint tool, rotate credentials, test kết nối an toàn.

**Independent Test**: Gọi 7 endpoint bằng `ADMIN`/`USER`, kiểm tra redaction và audit.

- [ ] T012 [US1] Rà soát `src/modules/integration/entities/integration-endpoint.entity.ts` với [POST tạo](contracts/integration/POST_admin_integration_endpoints.md): đủ cột `code`, `name`, `baseUrl`, `authType`, credentials mã hoá, `timeoutMs`, `priority`, `active`, ràng buộc unique `code`
- [ ] T013 [US1] Đối chiếu `src/modules/integration/enums/integration-auth-type.enum.ts` (`NONE`, `API_KEY`, `BEARER_TOKEN`, `HMAC`) với [PATCH](contracts/integration/PATCH_admin_integration_endpoints_id.md)
- [ ] T014 [US1] Triển khai controller/service integration (hiện `src/modules/integration/` chỉ có entity và module) theo 7 hợp đồng trong `contracts/integration/`
- [ ] T015 [P] [US1] Test redaction: response/audit không chứa credentials plaintext (hiến pháp R7) — dùng `src/common/utils/redact.ts`, `src/common/crypto/crypto.service.ts`
- [ ] T016 [P] [US1] Test `POST .../{id}/test` không giữ DB transaction; test soft delete giữ dispatch history
- [ ] T017 [US1] Xác nhận mọi thao tác ghi gọi `src/modules/system/services/audit.service.ts`

---

## Phase 4: User Story 2 - Yêu cầu mã tiếp sức và thanh toán (Priority: P1)

**Goal**: Tạo request `ACTIVE`, pay bằng ví → `PROCESSING`, xem trạng thái và `resultFlags`.

**Independent Test**: Pay hai lần cùng `Idempotency-Key`, ví chỉ trừ một lần.

- [ ] T018 [US2] Rà soát `src/modules/automation/entities/support-code-request.entity.ts` và `enums/support-code-request-status.enum.ts` với [POST tạo](contracts/automation/POST_support_code_requests.md), [GET chi tiết](contracts/automation/GET_support_code_requests_id.md)
- [ ] T019 [US2] Triển khai controller/service pay theo [pay](contracts/automation/POST_support_code_requests_id_pay.md): trừ ví, order `SUPPORT_CODE`, outbox sau commit, dùng `src/modules/system/services/idempotency.service.ts` và `outbox.service.ts`
- [ ] T020 [P] [US2] Test idempotency pay (hiến pháp R5) và concurrency ví (R4)
- [ ] T021 [P] [US2] Test access-control: user không xem request của user khác (R6)
- [ ] T022 [US2] Giải quyết `[NEEDS CLARIFICATION]` FR-015: quan hệ với `src/modules/buff-tuong-tac/services/buff-tuong-tac.service.ts` và BIZ-17

---

## Phase 5: User Story 3 - Dispatch và callback tool (Priority: P1)

**Goal**: Fan-out theo `priority`, callback có chữ ký, retry qua outbox.

**Independent Test**: Callback lặp và callback sai chữ ký.

- [ ] T023 [US3] Rà soát `src/modules/automation/entities/support-dispatch.entity.ts` và `enums/support-dispatch-status.enum.ts` với [callback](contracts/automation/POST_callbacks_tools_id.md)
- [ ] T024 [US3] Triển khai verify HMAC/timestamp/idempotency cho callback; map `SUCCESS`/`FAILED`/`PARTIAL_SUCCESS`
- [ ] T025 [US3] Triển khai [retry](contracts/automation/POST_admin_support_code_requests_id_retry.md) qua `outbox.service.ts`, không gọi tool trong transaction
- [ ] T026 [P] [US3] Test idempotency callback (R5) và outbox worker (`src/modules/system/services/outbox.service.spec.ts` đã có, mở rộng nếu cần)
- [ ] T027 [P] [US3] Rà soát [GET admin danh sách](contracts/automation/GET_admin_support_code_requests.md) và [chi tiết](contracts/automation/GET_admin_support_code_requests_id.md)

---

## Phase 6: User Story 4 - Ticket hỗ trợ (Priority: P2)

**Independent Test**: User B không xem được ticket của user A; poll `afterId`.

- [ ] T028 [US4] Rà soát `src/modules/support/entities/support-ticket.entity.ts`, `support-message.entity.ts`, `enums/support-ticket-status.enum.ts`, `support-message-sender-type.enum.ts` với [contracts/support/](contracts/support/POST_tickets.md)
- [ ] T029 [US4] Triển khai 9 endpoint ticket (user + admin) theo `contracts/support/*tickets*`
- [ ] T030 [P] [US4] Test access-control ticket (R6) và polling `afterId`
- [ ] T031 [US4] Chốt bảng chuyển trạng thái ticket (xem T011)

---

## Phase 7: User Story 5 - Bảo hành (Priority: P2)

**Independent Test**: Claim quá hạn bị từ chối; không cấp trùng replacement inventory.

- [ ] T032 [US5] Rà soát `src/modules/support/entities/warranty-claim.entity.ts` và `enums/warranty-claim-status.enum.ts` với [POST claim](contracts/support/POST_warranty_claims.md)
- [ ] T033 [US5] Triển khai 6 endpoint claim (user + admin), ghi audit cho approve/reject/fulfill
- [ ] T034 [P] [US5] Test replacement inventory không cấp trùng (concurrency, R4) và access-control (R6)

---

## Phase 8: User Story 6 - Dashboard, báo cáo, audit (Priority: P2)

**Independent Test**: `USER` bị từ chối; filter audit log; báo cáo theo `from`/`to`/`timezone`.

- [ ] T035 [US6] Đối chiếu `src/modules/system/controllers/admin-system.controller.ts` (`dashboard/overview`, `reports/summary`, `audit-logs`) với [3 hợp đồng system](contracts/system/GET_admin_dashboard_overview.md)
- [ ] T036 [P] [US6] Rà soát `src/modules/system/services/system-query.service.ts`, `report-metrics.ts`, `report-period.ts` và chạy `src/modules/system/report-metrics.spec.ts`, `report-period.spec.ts` qua `npm run test`
- [ ] T037 [P] [US6] Rà soát `src/modules/system/entities/admin-audit-log.entity.ts` và `audit.service.ts`: redact diff, filter `actorId`, `action`, `entityType`, `from`, `to`

---

## Phase 9: Polish

- [ ] T038 Chạy `npm run build` và `npm run lint`
- [ ] T039 Chạy lại `node scripts/check-specs-links.mjs specs/003-platform` sau mỗi thay đổi hợp đồng
