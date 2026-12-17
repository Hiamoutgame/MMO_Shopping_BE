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
- [ ] T011 Chốt các điểm `[NEEDS CLARIFICATION]` trong `spec.md` (callback endpoint lạ, callback muộn, bảng chuyển trạng thái ticket/claim)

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

## Phase 4–5: User Story 2, 3 - Mã tiếp sức, dispatch, callback (đã gỡ)

Hệ mã tiếp sức đã gỡ khỏi code ngày 2026-12-13. Các task T018–T027 của hai phase này không còn làm.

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

---

## Phase 10: Chặng 2 — `/admin/tickets` kiểu Messenger (QĐ 6)

- [X] T040 [US4] Bổ sung `account: { id, email, displayName }` vào response `GET /api/v1/admin/tickets` và `GET /api/v1/admin/tickets/:id` (không lộ `passwordHash`/secret), hỗ trợ `search?` trong `QueryTicketsDto` & `SupportService.listAdminTickets`, và hỗ trợ `reason?` optional trong `UpdateTicketStatusDto` (`src/modules/support/`). _(Done: cập nhật `support.dto.ts` + `support.service.ts`; query `account.name` và serialize thành `displayName`)_
- [X] T041 [P] [US4] Bổ sung unit test trong `src/modules/support/services/support.service.spec.ts` kiểm tra `listAdminTickets` (filter `search`, trả `account` an toàn), `getAdminTicket` (trả `account` + `messages` tăng dần), `updateTicketStatus` (transition hợp lệ/bất hợp lệ + audit) và `replyTicket`. _(Done: 8 test mới + 2 test DTO trim/validate trong `support.service.spec.ts`, pass 100%)_
- [X] T042 [US4] Refactor `MMO_Shopping_FE/src/pages/admin/AdminTicketsPage.tsx` (kèm `models/admin.ts`, `adminExtendedApi.ts`, `docs/admin-api-mapping.md`) thành giao diện chat 2 cột kiểu Messenger (`QĐ 6`): cột trái tìm kiếm + pills lọc trạng thái + danh sách hội thoại; cột phải header avatar + tên/email khách + `<select>` đổi trạng thái cạnh avatar gọi PATCH ngay + nút "Tải tin nhắn" + ghi chú không realtime. (Verified: `pnpm lint` + `pnpm build` PASS)
