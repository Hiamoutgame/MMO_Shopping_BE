# Implementation Plan: Nền tảng vận hành — endpoint tools, Buff tương tác, hỗ trợ và quản trị hệ thống

**Branch**: `003-platform` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-platform/spec.md`

## Summary

> **Cập nhật 2026-12-13**: hệ "mã tiếp sức" (`AutomationModule`, `SupportCodeRequest`, `SupportDispatch`, route `/v1/support-code-requests`, `/v1/callbacks/tools`) đã gỡ khỏi code ngày 2026-12-13; nghiệp vụ tương ứng là Buff tương tác (`src/modules/buff-tuong-tac/`). Bảng `support_code_requests`, `support_dispatches` và `OrderType.SUPPORT_CODE` còn trong DB để đọc dữ liệu cũ. Phần `automation` bên dưới là lịch sử, không còn trong source; hợp đồng `contracts/automation/` đã xoá.

Mảng này chuẩn hoá 33 hợp đồng API của lớp vận hành: `integration` (7), `automation` (8), `support` (15), `system` (3). Hiện trạng source (kiểm tra bằng `ls`): `src/modules/integration`, `automation`, `support` mới có `entities/`, `enums/` và file module; chưa có `controllers/` hay `services/`. Riêng `system` đã có `AdminSystemController` (`dashboard/overview`, `reports/summary`, `audit-logs`), `AuditService`, `IdempotencyService`, `OutboxService`, `SystemQueryService`. Vì vậy phần lớn hợp đồng là **thiết kế đích**, chưa phải hành vi đã triển khai; plan này không khẳng định đã chạy.

Các quyết định kỹ thuật dẫn từ hợp đồng:

- **Tool credentials** mã hoá khi lưu, redact khi trả/ghi log/audit.
- **Gọi tool ngoài DB transaction**: test connection, dispatch, retry đều đi qua outbox hoặc chạy sau commit.
- **Idempotency**: `pay`, `retry`, `callback` dùng `Idempotency-Key` (callback dùng thêm `X-Signature`, `X-Timestamp`).
- **Phân quyền**: route `admin/*` yêu cầu `ADMIN`; route người dùng kiểm tra quyền sở hữu dữ liệu.
- **Báo cáo**: read query từ dữ liệu giao dịch, không có API công khai cho outbox worker.

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js), Markdown cho tài liệu

**Primary Dependencies**: NestJS 11, TypeORM, `class-validator`, `class-transformer` (xem [plan nền tảng](../000-foundation/plan.md))

**Storage**: PostgreSQL (TypeORM code-first, `synchronize: false`, tiền `numeric(19,4)`, `timestamptz`, `uuid`, `jsonb` cho metadata/diff)

**Testing**: Jest qua `npm run test`; đã có `src/modules/system/report-metrics.spec.ts`, `report-period.spec.ts`, `services/idempotency.service.spec.ts`, `services/outbox.service.spec.ts`; `npm run build`, `npm run lint` bắt buộc

**Target Platform**: Linux server (backend modular monolith)

**Project Type**: web-service

**Performance Goals**: không có con số trong nguồn. [NEEDS CLARIFICATION: ngưỡng cho timeout dispatch, kích thước batch worker, thời gian phản hồi báo cáo]

**Constraints**: không gọi HTTP external trong DB transaction; callback không dùng JWT; secret không xuất hiện trong response, log, audit; mọi thay đổi schema qua migration mới

**Scale/Scope**: 33 endpoint, 6 user story, 4 module (`integration`, `automation`, `support`, `system`)

## Constitution Check

Đối chiếu `.specify/memory/constitution.md` (Version 1.0.0).

| # | Nguyên tắc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | FR-001, FR-013, FR-016, FR-022: `admin/*` chỉ `ADMIN`, API cá nhân kiểm tra quyền sở hữu | **PASS** (thiết kế); guard thực tế cần xác nhận khi có controller |
| II | Tiền và hàng nhất quán | FR-008/009 (pay bằng ví, order `SUPPORT_CODE`, outbox sau commit, idempotency), FR-019 (không cấp trùng replacement inventory) | **PASS** (thiết kế) |
| III | Dữ liệu nhạy cảm không lộ | FR-002, FR-006, FR-025: credentials mã hoá, `credentialsConfigured`, redact diff | **PASS** (thiết kế) |
| IV | Schema đổi bằng migration | Không đề xuất đổi schema trong mảng này; nếu cần bổ sung cột phải qua migration mới | **PASS** |
| V | Phân tầng module và helper | Entity nằm trong `src/modules/<module>/entities/`; `report-metrics.ts`, `report-period.ts` là logic thuần tuý | **PASS** |
| VI | API contract thay đổi có kiểm soát | 33 file hợp đồng giữ nguyên văn gốc, envelope và `Idempotency-Key` theo [api-conventions](../000-foundation/contracts/api-conventions.md) | **PASS** |
| VII | Bằng chứng trước khi khẳng định | Spec ghi rõ phần đã có entity/controller và phần mới là thiết kế; các điểm thiếu căn cứ gắn `[NEEDS CLARIFICATION]` | **PASS** |

**Kết luận**: PASS, không có vi phạm cần ghi vào Complexity Tracking. Lưu ý rủi ro: hợp đồng integration/automation/support chưa có controller tương ứng, nên nguyên tắc II, III chỉ được coi là đạt ở mức thiết kế cho tới khi có triển khai và kiểm thử (R4, R5, R6, R7 của hiến pháp).

## Project Structure

### Documentation (this feature)

```text
specs/003-platform/
├── plan.md
├── spec.md
├── tasks.md
├── contracts/
│   ├── integration/   # 7 file: CRUD endpoint tools, rotate-credentials, test
│   ├── support/       # 15 file: tickets, warranty-claims (user/admin)
│   └── system/        # 3 file: dashboard, reports summary, audit logs
└── history/           # (trống)
```

### Source Code (repository root)

```text
src/modules/
├── integration/    # entities/integration-endpoint.entity.ts, enums/integration-auth-type.enum.ts, integration.module.ts
├── support/        # entities/support-ticket|support-message|warranty-claim.entity.ts, enums/*, support.module.ts
├── system/         # controllers/admin-system.controller.ts, services/{audit,idempotency,outbox,system-query}.service.ts,
│                   # entities/{admin-audit-log,idempotency-record,outbox-event,system-setting}.entity.ts,
│                   # report-metrics.ts, report-period.ts (+ .spec.ts)
└── buff-tuong-tac/ # controllers/buff-tuong-tac.controller.ts (route v1/campaigns), services/, entities/ — module campaign liên quan nhưng khác route
```

**Structure Decision**: Giữ cấu trúc modular monolith hiện có; mảng này chỉ thêm lớp tài liệu trong `specs/003-platform/`. Việc triển khai controller/service cho `integration`, `automation`, `support` (nếu làm) thuộc task riêng và phải cập nhật hợp đồng cùng lúc.

## Complexity Tracking

Không có vi phạm; bảng để trống có chủ đích.

## Cập nhật Chặng 2 (15/12/2026 — QĐ 6: `/admin/tickets` kiểu Messenger)

- **Backend (`src/modules/support/`)**:
  - `GET /api/v1/admin/tickets` và `GET /api/v1/admin/tickets/:id` trả kèm thông tin khách hàng thu gọn `account: { id, email, displayName }` (redacted tuyệt đối, không lộ `passwordHash` hay refresh token).
  - `QueryTicketsDto` bổ sung `search?` tìm kiếm theo `subject`, `account.email`, `account.displayName`, hoặc `id` (text cast an toàn, không crash khi chuỗi không phải UUID).
  - `PATCH /api/v1/admin/tickets/:id/status` chạy trong transaction với `pessimistic_write`, kiểm tra transition hợp lệ và ghi `AdminAuditLog` (hỗ trợ lưu `reason?` nếu truyền).
- **Frontend (`MMO_Shopping_FE/src/pages/admin/AdminTicketsPage.tsx`)**:
  - Giao diện chat 2 cột kiểu Messenger (responsive mobile): cột trái có ô tìm kiếm + filter pills theo trạng thái + danh sách hội thoại; cột phải có header avatar + tên/email khách + `<select>` đổi trạng thái ngay cạnh avatar (chọn là gọi PATCH ngay), khung tin nhắn, nút **"Tải tin nhắn"** kèm ghi chú ngắn không realtime.
