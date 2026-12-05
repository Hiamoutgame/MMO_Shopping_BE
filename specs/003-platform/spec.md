# Feature Specification: Nền tảng vận hành — endpoint tools, Buff tương tác, hỗ trợ và quản trị hệ thống

**Feature Branch**: `003-platform`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Hợp đồng API của lớp nền tảng vận hành MMO Shopping: quản lý endpoint tools bên ngoài, yêu cầu mã tiếp sức (nay gọi là dịch vụ Buff tương tác) cùng callback từ tool, ticket hỗ trợ và bảo hành, dashboard/báo cáo/audit log cho admin."

> **Ghi chú tên gọi**: nghiệp vụ "mã tiếp sức / Chung Sức / support code request" trong các file hợp đồng gốc nay thuộc dịch vụ **Buff tương tác** (xem [BIZ-18](../000-foundation/contracts/rule-business.md)). Tên route/entity trong hợp đồng (`support-code-requests`, `SupportCodeRequest`) được giữ nguyên văn như bản gốc.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Quản lý endpoint tools bên ngoài (Priority: P1)

Là chủ shop (`ADMIN`), tôi cần tạo, xem, sửa, vô hiệu hoá các endpoint tool bên ngoài, kiểm tra kết nối và đổi credentials, để việc gửi yêu cầu Buff tương tác sang tool chạy ổn định mà không lộ secret.

Nguồn: [POST tạo](contracts/integration/POST_admin_integration_endpoints.md),
[GET danh sách](contracts/integration/GET_admin_integration_endpoints.md),
[GET chi tiết](contracts/integration/GET_admin_integration_endpoints_id.md),
[PATCH cập nhật](contracts/integration/PATCH_admin_integration_endpoints_id.md),
[DELETE](contracts/integration/DELETE_admin_integration_endpoints_id.md),
[POST rotate credentials](contracts/integration/POST_admin_integration_endpoints_id_rotate_credentials.md),
[POST test](contracts/integration/POST_admin_integration_endpoints_id_test.md),
`US-ADM-07` trong [user-story](../000-foundation/contracts/user-story.md).

**Why this priority**: Không có endpoint tool cấu hình đúng thì dispatch (US2) không có nơi gửi; đồng thời credentials là dữ liệu nhạy cảm nhất của mảng.

**Independent Test**: Gọi bộ endpoint `/api/v1/admin/integration-endpoints` bằng token `ADMIN` và `USER`; kiểm tra response chỉ có `credentialsConfigured`, mọi thao tác ghi để lại `AdminAuditLog`, test kết nối không giữ DB transaction.

**Acceptance Scenarios**:

1. **Given** admin gửi `code`, `name`, `baseUrl`, `authType`, `timeoutMs`, `priority`, `active`, **When** `POST /api/v1/admin/integration-endpoints`, **Then** endpoint được tạo (201), credentials (nếu có) được mã hoá và response không chứa plaintext.
2. **Given** một endpoint đã tạo, **When** admin xem danh sách hoặc chi tiết, **Then** chỉ thấy `credentialsConfigured`, danh sách lọc được theo `active`.
3. **Given** admin gọi rotate credentials với `credentials` mới, **When** xử lý xong, **Then** credentials mã hoá được thay, key/version tăng khi cần và có bản ghi audit đã redact.
4. **Given** admin gọi `POST .../{id}/test` với `samplePayload` tuỳ chọn, **When** hệ thống gọi tool, **Then** lời gọi HTTP chạy ngoài DB transaction.
5. **Given** admin `DELETE` một endpoint đã từng có dispatch, **When** xử lý, **Then** endpoint bị soft delete/deactivate và lịch sử dispatch còn nguyên.
6. **Given** người gọi là `USER` hoặc không có token, **When** gọi bất kỳ endpoint trên, **Then** nhận `FORBIDDEN` / `UNAUTHORIZED`.

---

### User Story 2 - Khách gửi yêu cầu mã tiếp sức và thanh toán bằng ví (Priority: P1)

Là khách (`USER`), tôi nhập mã và số lượng để tạo yêu cầu, trả tiền bằng ví, rồi theo dõi trạng thái tổng cùng kết quả từng tool.

Nguồn: [POST tạo request](contracts/automation/POST_support_code_requests.md),
[POST pay](contracts/automation/POST_support_code_requests_id_pay.md),
[GET danh sách](contracts/automation/GET_support_code_requests.md),
[GET chi tiết](contracts/automation/GET_support_code_requests_id.md),
`US-USR-16`, `US-USR-17` trong [user-story](../000-foundation/contracts/user-story.md).

**Why this priority**: Đây là luồng tạo doanh thu và là lý do tồn tại của endpoint tools.

**Independent Test**: Tạo request, pay hai lần cùng `Idempotency-Key` và kiểm tra ví chỉ bị trừ một lần, order `SUPPORT_CODE` chỉ có một, outbox chỉ ghi sau commit.

**Acceptance Scenarios**:

1. **Given** user gửi `code` và `quantity` hợp lệ, **When** `POST /api/v1/support-code-requests`, **Then** request được tạo ở trạng thái `ACTIVE`.
2. **Given** request `ACTIVE` của user, **When** `POST .../{id}/pay` kèm `Idempotency-Key`, **Then** ví bị trừ, order `SUPPORT_CODE` được tạo, request chuyển `PROCESSING` và outbox event được ghi sau commit.
3. **Given** pay bị gửi lại cùng `Idempotency-Key`, **When** replay, **Then** trả lại kết quả trước đó, không trừ ví lần hai.
4. **Given** request đã `PROCESSING` hoặc kết thúc, **When** user xem chi tiết, **Then** thấy trạng thái tổng, dispatch summary và `resultFlags`.
5. **Given** user A, **When** xem request của user B, **Then** không thấy dữ liệu của B.

---

### User Story 3 - Dispatch sang tools và nhận callback idempotent (Priority: P1)

Là hệ thống, tôi gửi yêu cầu đã thanh toán sang các endpoint tool theo thứ tự ưu tiên và nhận kết quả bất đồng bộ qua callback có chữ ký, để trạng thái request phản ánh đúng kết quả thực tế.

Nguồn: [POST callback](contracts/automation/POST_callbacks_tools_id.md),
[POST retry](contracts/automation/POST_admin_support_code_requests_id_retry.md),
[GET admin danh sách](contracts/automation/GET_admin_support_code_requests.md),
[GET admin chi tiết](contracts/automation/GET_admin_support_code_requests_id.md),
`US-USR-17`, `US-ADM-06`.

**Why this priority**: Nếu callback không idempotent hoặc không verify chữ ký thì trạng thái và doanh thu sai lệch.

**Independent Test**: Gửi cùng callback hai lần và callback sai `X-Signature`/`X-Timestamp`; kiểm tra lần hai trả cùng kết quả, chữ ký sai bị từ chối và dispatch không đổi trạng thái.

**Acceptance Scenarios**:

1. **Given** request `PROCESSING` có nhiều endpoint active, **When** worker xử lý outbox, **Then** fan-out theo `IntegrationEndpoint.priority` và `resultFlags` giữ đúng thứ tự dispatch.
2. **Given** tool gọi `POST /api/v1/callbacks/tools/{endpointCode}` với `externalRequestId`, `success`, `signature`, **When** chữ ký, timestamp và idempotency hợp lệ, **Then** dispatch được cập nhật và trạng thái request map sang `SUCCESS`, `FAILED` hoặc `PARTIAL_SUCCESS`.
3. **Given** callback bị gửi lặp, **When** replay, **Then** trả cùng kết quả đã xử lý, không cập nhật lần hai.
4. **Given** admin retry dispatch `FAILED`/`CANCELLED` kèm `Idempotency-Key`, **When** xử lý, **Then** việc gọi tool đi qua outbox, không gọi tool trong DB transaction.
5. **Given** admin xem chi tiết request, **When** gọi `GET /api/v1/admin/support-code-requests/{id}`, **Then** thấy dispatch theo từng tool.

---

### User Story 4 - Ticket hỗ trợ giữa khách và admin (Priority: P2)

Là khách, tôi tạo ticket và trao đổi với admin; là admin, tôi xem toàn bộ ticket, trả lời và đổi trạng thái.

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
2. **Given** admin truyền `from`, `to`, `timezone?`, **When** `GET /api/v1/admin/reports/summary`, **Then** nhận doanh thu, order, user, tồn kho, view và support-code theo khoảng thời gian.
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

**Mã tiếp sức / Buff tương tác** (US2, US3; nguồn [contracts/automation/](contracts/automation/POST_support_code_requests.md))

- **FR-008**: Request MUST bắt đầu ở `ACTIVE`; sau khi pay bằng ví chuyển `PROCESSING` và ghi outbox sau commit ([pay](contracts/automation/POST_support_code_requests_id_pay.md)).
- **FR-009**: `POST .../{id}/pay` và `POST .../{id}/retry` MUST yêu cầu header `Idempotency-Key`; replay trả lại kết quả trước đó.
- **FR-010**: Worker MUST fan-out theo thứ tự `IntegrationEndpoint.priority` và `resultFlags` MUST giữ đúng thứ tự dispatch.
- **FR-011**: Callback `POST /api/v1/callbacks/tools/{endpointCode}` MUST verify signature, timestamp và idempotency (header `X-Signature`, `X-Timestamp`, `Idempotency-Key`, không dùng JWT) và map kết quả sang `SUCCESS`, `FAILED`, `PARTIAL_SUCCESS` ([callback](contracts/automation/POST_callbacks_tools_id.md)).
- **FR-012**: Retry MUST chỉ áp cho dispatch `FAILED`/`CANCELLED` và đi qua outbox, không gọi tool trong DB transaction ([retry](contracts/automation/POST_admin_support_code_requests_id_retry.md)).
- **FR-013**: User MUST chỉ xem request của chính mình; admin xem toàn hệ thống, lọc `status`, `accountId`.
- **FR-014**: Admin MUST NOT tạo sẵn danh mục code (`US-ADM-06`).
- **FR-015**: Tên dịch vụ hướng khách là "Buff tương tác"; route/entity hợp đồng giữ tên `support-code-requests`. [NEEDS CLARIFICATION: quan hệ giữa luồng automation/SupportCodeRequest và module campaign `src/modules/buff-tuong-tac/` — [user-story](../000-foundation/contracts/user-story.md) ghi rõ campaign hiện chỉ nhận mã thành PENDING, chưa gọi tools hay thu tiền, và US-USR-16/17 không tự động coi là cùng workflow; cũng xem [BIZ-17](../000-foundation/contracts/rule-business.md) về việc chốt cách tính tiền]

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
- **SupportCodeRequest** (trạng thái `ACTIVE`, `PROCESSING`, `SUCCESS`, `PARTIAL_SUCCESS`, `FAILED`, `CANCELLED`) và **SupportDispatch** (`PENDING`, `SENT`, `SUCCEEDED`, `FAILED`, `CANCELLED`) — `src/modules/automation/entities/`.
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
