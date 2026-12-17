# Feature Specification: Nền tảng vận hành — endpoint tools, Buff tương tác, hỗ trợ và quản trị hệ thống

**Feature Branch**: `003-platform`

**Created**: 2026-12-05

**Status**: Draft

> **Cập nhật 2026-12-13**: US2, US3, FR-008–FR-015 không còn hiệu lực: hệ "mã tiếp sức" (`AutomationModule`, `SupportCodeRequest`, `SupportDispatch`, route `/v1/support-code-requests`, `/v1/callbacks/tools`) đã gỡ khỏi code ngày 2026-12-13; nghiệp vụ tương ứng là Buff tương tác (`src/modules/buff-tuong-tac/`). Bảng `support_code_requests`, `support_dispatches` và `OrderType.SUPPORT_CODE` còn trong DB để đọc dữ liệu cũ.

**Input**: User description: "Hợp đồng API của lớp nền tảng vận hành MMO Shopping: quản lý endpoint tools bên ngoài, ticket hỗ trợ và bảo hành, dashboard/báo cáo/audit log cho admin."


## User Scenarios & Testing *(mandatory)*

### User Story 1 - Kết nối công cụ ngoài / Đấu API (Chuyển sang Partner API Integration) (Priority: P1)

> **Cập nhật 15/12/2026 (`BIZ-UI-08`):** Hệ `AutomationModule` cũ đã gỡ 13/12/2026; nghiệp vụ Buff tương tác gọi thẳng nhà cung cấp qua cấu hình `external-integrations`. Trang `/admin/integrations` **không còn là màn hình CRUD endpoint tool rời rạc** mà chuyển sang phục vụ **Partner API Integration** (đấu API B2B kèm tài liệu API/OpenAPI trả từ backend lên frontend). Xem đặc tả đầy đủ tại [spec 007 — Partner API Integration](../007-user-partner-api/spec.md).
>
> Các endpoint CRUD `/api/v1/admin/integration-endpoints` cũ giữ trạng thái legacy/chờ dọn sau khi xác nhận không còn consumer.

Nguồn: [POST tạo](contracts/integration/POST_admin_integration_endpoints.md),
[GET danh sách](contracts/integration/GET_admin_integration_endpoints.md),
[GET chi tiết](contracts/integration/GET_admin_integration_endpoints_id.md),
[PATCH cập nhật](contracts/integration/PATCH_admin_integration_endpoints_id.md),
[DELETE](contracts/integration/DELETE_admin_integration_endpoints_id.md),
[POST rotate credentials](contracts/integration/POST_admin_integration_endpoints_id_rotate_credentials.md),
[POST test](contracts/integration/POST_admin_integration_endpoints_id_test.md),
`US-ADM-07` trong [user-story](../000-foundation/contracts/user-story.md).

**Why this priority**: Credentials là dữ liệu nhạy cảm nhất của mảng.

**Independent Test**: Gọi bộ endpoint `/api/v1/admin/integration-endpoints` bằng token `ADMIN` và `USER`; kiểm tra response chỉ có `credentialsConfigured`, mọi thao tác ghi để lại `AdminAuditLog`, test kết nối không giữ DB transaction.

**Acceptance Scenarios**:

1. **Given** admin gửi `code`, `name`, `baseUrl`, `authType`, `timeoutMs`, `priority`, `active`, **When** `POST /api/v1/admin/integration-endpoints`, **Then** endpoint được tạo (201), credentials (nếu có) được mã hoá và response không chứa plaintext.
2. **Given** một endpoint đã tạo, **When** admin xem danh sách hoặc chi tiết, **Then** chỉ thấy `credentialsConfigured`, danh sách lọc được theo `active`.
3. **Given** admin gọi rotate credentials với `credentials` mới, **When** xử lý xong, **Then** credentials mã hoá được thay, key/version tăng khi cần và có bản ghi audit đã redact.
4. **Given** admin gọi `POST .../{id}/test` với `samplePayload` tuỳ chọn, **When** hệ thống gọi tool, **Then** lời gọi HTTP chạy ngoài DB transaction.
5. **Given** admin `DELETE` một endpoint đã từng có dispatch, **When** xử lý, **Then** endpoint bị soft delete/deactivate và lịch sử dispatch còn nguyên.
6. **Given** người gọi là `USER` hoặc không có token, **When** gọi bất kỳ endpoint trên, **Then** nhận `FORBIDDEN` / `UNAUTHORIZED`.

---

### User Story 2, 3 - Mã tiếp sức, dispatch và callback tool (đã gỡ)

Đã gỡ ngày 2026-12-13, xem ghi chú đầu file.

---

### User Story 4 - Ticket hỗ trợ giữa khách và admin (Priority: P2)

Là khách, tôi tạo ticket và trao đổi với admin; là admin, tôi xem toàn bộ ticket, trả lời và đổi trạng thái.

> **Cập nhật UI/UX 15/12/2026 (`/admin/tickets`):**
> - Giao diện quản trị ticket thiết kế dạng **phiên chat 2 cột kiểu Messenger**:
>   - **Cột trái:** ô tìm kiếm + thanh filter pills theo trạng thái (Tất cả / Chưa giải quyết / Đang xử lý / Đã giải quyết / Đã đóng) + danh sách hội thoại theo khách hàng/ticket.
>   - **Cột phải:** header hiển thị avatar + tên/email khách hàng + **dropdown `<select>` đổi trạng thái ticket nằm ngay kế avatar/tên khách** (chọn là cập nhật ngay qua `PATCH /admin/tickets/:id/status`, bỏ nút "Cập nhật trạng thái" riêng ở cuối modal).
>   - **Ghi chú không realtime:** vì ứng dụng dùng REST polling (chưa có WebSocket), hiển thị rõ nút **"Tải tin nhắn"** kèm ghi chú ngắn cho admin biết cần bấm tải lại để xem phản hồi mới của khách.

Nguồn: [POST tạo ticket](contracts/support/POST_tickets.md),
[GET ticket của tôi](contracts/support/GET_tickets.md),
[GET chi tiết](contracts/support/GET_tickets_id.md),
[GET messages](contracts/support/GET_tickets_id_messages.md),
[POST message](contracts/support/POST_tickets_id_messages.md),
[GET admin danh sách](contracts/support/GET_admin_tickets.md),
[GET admin chi tiết](contracts/support/GET_admin_tickets_id.md),
[POST admin reply](contracts/support/POST_admin_tickets_id_reply.md),
[PATCH admin status](contracts/support/PATCH_admin_tickets_id_status.md),
`US-USR-18`, `US-ADM-08`.

**Why this priority**: Kênh hỗ trợ cần thiết nhưng không chặn luồng doanh thu.

**Independent Test**: Tạo ticket bằng user A, thử xem bằng user B (phải thất bại), admin reply và đổi trạng thái, poll messages bằng `afterId`.

**Acceptance Scenarios**:

1. **Given** user gửi `subject` và `message`, **When** `POST /api/v1/tickets`, **Then** tạo ticket cùng message đầu tiên.
2. **Given** user xem ticket của mình, **When** gọi chi tiết hoặc `messages?afterId=`, **Then** nhận message theo kiểu REST polling (V1 chưa có WebSocket).
3. **Given** user gọi ticket của người khác, **When** truy cập, **Then** bị từ chối, không lộ dữ liệu.
4. **Given** admin reply hoặc đổi `status` (kèm `reason?`), **When** xử lý xong, **Then** message/trạng thái được cập nhật.

---

### User Story 5 - Yêu cầu và xử lý bảo hành (Priority: P2)

Là khách, tôi yêu cầu bảo hành cho hàng đã mua còn hạn; là admin, tôi duyệt, từ chối hoặc hoàn tất claim và gán hàng thay thế.

Nguồn: [POST claim](contracts/support/POST_warranty_claims.md),
[GET claim của tôi](contracts/support/GET_warranty_claims.md),
[GET chi tiết](contracts/support/GET_warranty_claims_id.md),
[GET admin danh sách](contracts/support/GET_admin_warranty_claims.md),
[GET admin chi tiết](contracts/support/GET_admin_warranty_claims_id.md),
[PATCH admin](contracts/support/PATCH_admin_warranty_claims_id.md),
`US-USR-19`, `US-ADM-09`.

**Why this priority**: Liên quan trực tiếp tới inventory và tiền, nhưng chỉ phát sinh sau khi bán hàng.

**Independent Test**: Tạo claim với order item không thuộc user (phải bị từ chối), claim quá hạn (phải bị từ chối), admin fulfill hai claim với cùng replacement inventory (claim thứ hai phải thất bại).

**Acceptance Scenarios**:

1. **Given** `orderItemId` thuộc user, `inventoryItemId` đã bán và còn hạn bảo hành snapshot, **When** `POST /api/v1/warranty-claims`, **Then** claim được tạo.
2. **Given** admin approve/reject/fulfill qua `PATCH /api/v1/admin/warranty-claims/{id}`, **When** xử lý, **Then** có `AdminAuditLog` và replacement inventory không được cấp trùng.
3. **Given** user khác, **When** xem claim, **Then** bị từ chối.

---

### User Story 6 - Dashboard, báo cáo và audit log cho admin (Priority: P2)

Là chủ shop, tôi xem tổng quan hệ thống, báo cáo theo khoảng thời gian và tra cứu audit log thay đổi.

Nguồn: [GET dashboard](contracts/system/GET_admin_dashboard_overview.md),
[GET báo cáo](contracts/system/GET_admin_reports_summary.md),
[GET audit logs](contracts/system/GET_admin_audit_logs.md),
`US-ADM-10`, `US-ADM-11`.

**Why this priority**: Phục vụ vận hành và đối soát; chỉ đọc nên rủi ro thấp.

**Independent Test**: Gọi ba endpoint bằng `ADMIN` và `USER`; xác nhận `USER` bị từ chối, báo cáo nhận `from`/`to`/`timezone`, audit log lọc theo `actorId`, `action`, `entityType`, `from`, `to` và diff đã redact.

**Acceptance Scenarios**:

1. **Given** admin, **When** `GET /api/v1/admin/dashboard/overview`, **Then** nhận số liệu tổng quan từ read query.
2. **Given** admin truyền `from`, `to`, `timezone?`, **When** `GET /api/v1/admin/reports/summary`, **Then** nhận doanh thu, order, user, tồn kho và view theo khoảng thời gian.
3. **Given** admin lọc audit log, **When** `GET /api/v1/admin/audit-logs`, **Then** nhận danh sách phân trang theo envelope chuẩn, dữ liệu nhạy cảm trong diff đã redact.

### Edge Cases

- Callback tới `endpointCode` không tồn tại hoặc endpoint đã bị vô hiệu hoá: kết quả không được nêu trong nguồn. [NEEDS CLARIFICATION: mã lỗi và hành vi cụ thể]
- Callback tới muộn sau khi request đã `CANCELLED`/kết thúc: nguồn không mô tả. [NEEDS CLARIFICATION]
- Quy tắc map `PARTIAL_SUCCESS` khi một số dispatch còn `PENDING`/`SENT`: nguồn chỉ nêu "all true = SUCCESS, all false = FAILED, mixed = PARTIAL_SUCCESS" ([user-story](../000-foundation/contracts/user-story.md) `US-USR-17`).
- Pay request khi số dư ví không đủ hoặc request không còn `ACTIVE`: mã lỗi cụ thể không có trong hợp đồng ngoài danh sách chung.
- Test connection tới `baseUrl` timeout: dùng `timeoutMs` của endpoint; response chi tiết không nêu trong nguồn.
- Xoá endpoint đang được dispatch chờ xử lý: nguồn chỉ nói không xoá lịch sử dispatch. [NEEDS CLARIFICATION]
- Replacement inventory đã được cấp cho claim khác: phải bị từ chối (`CONFLICT`); mã lỗi chính xác chưa nêu.

## Requirements *(mandatory)*

### Functional Requirements

**Endpoint tools** (US1; nguồn [contracts/integration/](contracts/integration/POST_admin_integration_endpoints.md))

- **FR-001**: Hệ thống MUST cung cấp CRUD endpoint tool dưới `/api/v1/admin/integration-endpoints`, chỉ cho `ADMIN`.
- **FR-002**: Credentials MUST được lưu mã hoá, không trả plaintext; response mặc định chỉ có `credentialsConfigured` ([GET chi tiết](contracts/integration/GET_admin_integration_endpoints_id.md)).
- **FR-003**: Hệ thống MUST hỗ trợ rotate credentials, thay giá trị mã hoá và tăng key/version khi cần ([rotate](contracts/integration/POST_admin_integration_endpoints_id_rotate_credentials.md)).
- **FR-004**: Test connection MUST chạy ngoài DB transaction ([test](contracts/integration/POST_admin_integration_endpoints_id_test.md)).
- **FR-005**: Xoá endpoint MUST là soft delete/deactivate và không xoá dispatch history ([DELETE](contracts/integration/DELETE_admin_integration_endpoints_id.md)).
- **FR-006**: Mọi thao tác tạo/cập nhật/xoá/rotate credentials MUST ghi `AdminAuditLog`, secret redact trong diff.
- **FR-007**: `authType` MUST thuộc tập `NONE`, `API_KEY`, `BEARER_TOKEN`, `HMAC` (`IntegrationAuthType` trong `src/modules/integration/enums/`). Hợp đồng chỉ nêu "enum viết hoa trong entities", không liệt kê giá trị.

**Mã tiếp sức** (US2, US3): FR-008–FR-015 đã gỡ, xem ghi chú đầu file.

**Ticket và bảo hành** (US4, US5; nguồn [contracts/support/](contracts/support/POST_tickets.md))

- **FR-016**: Ticket V1 MUST dùng REST polling; user chỉ xem ticket/claim của chính mình, admin xem toàn hệ thống.
- **FR-017**: Tạo ticket MUST tạo kèm message đầu tiên; message nhận `message`, `attachments?`.
- **FR-018**: Warranty claim MUST gắn với order item thuộc user, inventory đã bán và còn hạn bảo hành snapshot ([POST claim](contracts/support/POST_warranty_claims.md)).
- **FR-019**: Admin approve/reject/fulfill MUST ghi audit; replacement inventory MUST NOT cấp trùng ([PATCH](contracts/support/PATCH_admin_warranty_claims_id.md)).
- **FR-020**: Trạng thái ticket (`OPEN`, `PENDING_ADMIN`, `PENDING_USER`, `RESOLVED`, `CLOSED`) và claim (`REQUESTED`, `APPROVED`, `REJECTED`, `FULFILLED`, `CANCELLED`) theo enum trong `src/modules/support/enums/`. [NEEDS CLARIFICATION: bảng chuyển trạng thái hợp lệ không có trong hợp đồng]

**Dashboard/báo cáo/audit** (US6; nguồn [contracts/system/](contracts/system/GET_admin_audit_logs.md))

- **FR-021**: Dashboard/báo cáo MUST ưu tiên read query từ transaction data, không tạo public API cho outbox worker.
- **FR-022**: Audit log MUST chỉ admin đọc được, phân trang theo envelope chuẩn, diff nhạy cảm redact.
- **FR-023**: Báo cáo MUST nhận `from`, `to`, `timezone?` ([báo cáo](contracts/system/GET_admin_reports_summary.md)).

**Chung**

- **FR-024**: Mọi endpoint MUST dùng envelope `{ success, data, message, errorCode }` và phân trang `page`/`pageSize` theo [api-conventions](../000-foundation/contracts/api-conventions.md).
- **FR-025**: Không trả `passwordHash`, refresh-token hash, `encryptedPayload`, credentials tool hoặc payload của user khác ([BIZ-09](../000-foundation/contracts/rule-business.md)).
- **FR-026**: Ghi tiền/hàng qua transaction và idempotency theo [BIZ-15](../000-foundation/contracts/rule-business.md).

### Key Entities

- **IntegrationEndpoint**: tool bên ngoài (`code`, `name`, `baseUrl`, `authType`, credentials mã hoá, `timeoutMs`, `priority`, `active`) — `src/modules/integration/entities/integration-endpoint.entity.ts`.
- **SupportTicket**, **SupportMessage** (người gửi `USER`/`ADMIN`/`SYSTEM`), **WarrantyClaim** — `src/modules/support/entities/`.
- **AdminAuditLog**, **OutboxEvent** (`PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`, `DEAD`), **IdempotencyRecord**, **SystemSetting** — `src/modules/system/entities/`.

Chi tiết cột/ràng buộc xem [entities](../000-foundation/contracts/entities.md).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% response của endpoint integration không chứa credentials plaintext hay `encryptedCredentials`.
- **SC-002**: Gửi lại cùng `Idempotency-Key` cho pay/retry/callback không tạo thêm bút toán ví, order hay thay đổi dispatch.
- **SC-003**: 100% thao tác ghi của admin trên endpoint tools và warranty có bản ghi `AdminAuditLog` đã redact.
- **SC-004**: User không truy cập được ticket, claim, request của user khác (0 trường hợp rò rỉ trong kiểm thử access-control).
- **SC-005**: Không có lời gọi HTTP tới tool bên trong DB transaction (test connection, dispatch, retry).
- **SC-006**: 33 file hợp đồng của mảng đều đủ các mục bắt buộc theo [api-conventions](../000-foundation/contracts/api-conventions.md) và `node scripts/check-specs-links.mjs specs/003-platform` không báo link gãy.
- **SC-007**: Mỗi User Story có kiểm thử/hạng mục rà soát trong [tasks.md](tasks.md).
