# Tasks: Trang quản trị toàn quyền cho chủ shop

**Input**: Design documents from `/specs/005-admin-panel/`

**Prerequisites**: plan.md, spec.md, contracts/api-admin-panel.md

**Tests**: Có test đi kèm từng story (unit, tích hợp DB, e2e). Test viết trước và phải fail trước khi
code (Hiến pháp mục 3, 4). Task `[ ]` là **chưa làm**; không đánh `[x]` khi chưa có bằng chứng chạy thật.

**Organization**: Task nhóm theo phase rồi theo user story. Đường dẫn dưới `src/modules/<module>/`
được viết rút gọn là `<module>/`.

## Format: `[ID] [P?] [Story] Description (FR liên quan)`

- **[P]**: có thể làm song song (khác file, không phụ thuộc task chưa xong)
- **[USn]**: user story liên quan; Phase 1, 2, 18 không gắn story
- **[BLOCKED #n]**: chờ quyết định số n ở mục "Phụ thuộc quyết định" của [plan.md](plan.md); chữ cái A..H là điểm bổ sung của plan

---

## Phase 1: Setup

**Purpose**: Chốt điều kiện đầu vào, ghi baseline trước khi sửa code.

- [ ] T001 Chạy và ghi baseline `npm run build`, `npm run lint`, `npm test -- --runInBand`; phân biệt lỗi sẵn có
- [ ] T002 [P] Tạo thư mục `tests/admin-panel/` và helper dùng chung `tests/helpers/admin-access.ts` (hàm kiểm một route trả 401 cho guest, 403 cho `USER`) (FR-001, SC-001)
- [ ] T003 [P] Xin duyệt dependency mới: thư viện gửi mail (US13), làm sạch HTML (US4, US11), lập lịch tuỳ chọn (điểm G); ghi quyết định vào plan
- [ ] T004 [P] Chốt các điểm chặn P1 với chủ dự án (#1 đã chốt 14/12/2026: theo từng nick): #2, #3, #4, #7, A, B, E, F (không tự chốt thay)

---

## Phase 2: Foundational (blocking)

**Purpose**: Hạ tầng dùng chung cho nhiều story. Chưa xong thì chưa bắt đầu Phase 3 trở đi.

- [ ] T005 [P] Hàm thuần `common/utils/csv.ts` (escape, chống công thức `=`, `+`, `-`, `@`) kèm `csv.spec.ts` (R7)
- [ ] T006 [P] Decorator `common/decorators/client-meta.decorator.ts` trả `{ ip, userAgent }` từ request, dựa `trust proxy` đã cấu hình (FR-012, FR-033) [BLOCKED #12 cho giá trị thật]
- [ ] T007 [P] Mở rộng `common/utils/redact.ts` che thêm `botToken`, `smtp`, `apiKey`, `proofUrl` không đổi; cập nhật `redact.spec.ts` (FR-014, FR-020, SC-006)
- [ ] T008 [P] Khai báo hằng mã lỗi mới `common/errors/admin-panel-error-codes.ts`: `MAINTENANCE`, `PURCHASE_COOLDOWN`, `PAYMENT_METHOD_DISABLED`, `IP_BLOCKED`, `PURCHASE_QUANTITY_OUT_OF_RANGE`, `SMTP_NOT_CONFIGURED`, `INSUFFICIENT_FUNDS` và kiểm `AllExceptionsFilter` trả đúng envelope/HTTP status
- [ ] T009 Migration `AddWalletLedgerReferenceColumns`: `wallet_transactions.reason`, `created_by_account_id`, `ref_type`, `ref_id`, chỉ mục `(ref_type, ref_id)`, unique một phần cho `purpose='DEPOSIT_BONUS'` (R2)
- [ ] T010 Cập nhật `finance/entities/wallet-transaction.entity.ts` và đầu vào của `FinanceService.credit/debit` nhận `reason`, `createdByAccountId`, `refType`, `refId`; giữ hành vi cũ khi không truyền (FR-009, FR-039)
- [ ] T011 `SettingsService` trong `system/services/settings.service.ts`: đọc/ghi theo khoá `settings.<group>`, cache bộ nhớ có TTL ngắn và vô hiệu hoá khi ghi, trường secret mã hoá bằng `CryptoService`, trả `...Configured` (FR-015, FR-020)
- [ ] T012 [P] `system/services/settings.service.spec.ts`: ghi secret, đọc không lộ giá trị gốc, cache bị vô hiệu sau ghi, diff cho audit đã che
- [ ] T013 Sửa `finance/services/finance.service.ts` `reconcile` để nhận biết dòng ledger `ADMIN_ADJUSTMENT`, `MANUAL_DEPOSIT`, `DEPOSIT_BONUS`, `AFFILIATE_PAYOUT` không gắn `payment_transaction_id` (R2, SC-002)
- [ ] T014 [P] Test `reconcile` sạch sau chuỗi nạp, thưởng, điều chỉnh, hoàn (SC-002) trong `finance/services/finance.reconcile.integration.spec.ts`
- [ ] T015 Migration up/down/up cho T009 trên DB test sạch (SC-010)

**Checkpoint**: Nền sẵn sàng, bắt đầu các story.

---

## Phase 3: User Story 1 - Dashboard lợi nhuận (Priority: P1)

**Goal**: Overview có `newMembers`, `orders`, `revenue`, `cost`, `profit`, `costMissing` cho 4 mốc. **Independent Test**: tạo nick có giá vốn, mua 2 đơn, hoàn 1 đơn, gọi overview.

- [ ] T016 [P] [US1] Unit test hàm thuần `system/report-dashboard-period.ts` (`today|week|month|all`, tz `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai) (FR-007) [BLOCKED #3]
- [ ] T017 [P] [US1] Unit test hàm thuần `system/report-profit.ts` (doanh thu, giá vốn, lợi nhuận bằng `Decimal`, `costMissing`) (FR-006, SC-005)
- [ ] T018 [P] [US1] e2e `tests/admin-panel/dashboard-profit.spec.ts`: giá bán 100000 giá vốn 60000 → lãi 40000; 3 nick giá vốn khác nhau; sửa giá vốn không đổi đơn cũ; thiếu giá vốn → `costMissing`; đơn hoàn; `USER` bị 403 (US1 kịch bản 1-5)
- [ ] T019 [US1] Migration `AddInventoryCostPriceAndOrderItemTotalCost` (`inventory_items.cost_price` nullable, `order_items.total_cost`, `cost_missing`, check `>= 0`, chỉ mục thời gian đơn); đơn cũ gắn `cost_missing = true` (FR-004, FR-005)
- [ ] T020 [P] [US1] `inventory/entities/inventory-item.entity.ts` và DTO tạo/sửa thêm `costPrice` (decimal string `>= 0` hoặc `null`); thêm `POST /admin/inventory-items/bulk` nhập nhiều nick với một `costPrice` chung, một nick lỗi thì không tạo nick nào (FR-004)
- [ ] T021 [P] [US1] Test rò rỉ: API công khai `catalog.controller.ts` và giỏ hàng không trả `costPrice` (`tests/security/data-leak.spec.ts`) (Hiến pháp III)
- [ ] T022 [US1] `commerce/entities/order-item.entity.ts` thêm `totalCost`, `costMissing`; `CommerceService.checkout` và `DirectPaymentHandler` chụp snapshot trong cùng transaction chuyển nick sang `SOLD` (FR-005)
- [ ] T023 [US1] Hàm thuần `system/report-dashboard-period.ts` và `system/report-profit.ts` (làm cho T016, T017 pass)
- [ ] T024 [US1] `SystemQueryService.getDashboardOverview`: thêm khối `periods` 4 mốc, `recentOrders` 10, `recentDeposits` 10; tổng hợp bằng SQL `SUM` numeric; xử lý đơn hoàn theo quyết định (FR-006, FR-007) [BLOCKED #2, B]
- [ ] T025 [US1] Giữ nguyên khoá `last24Hours`/`last30Days` hiện có và thêm khối mới (không phá FE hiện tại) [BLOCKED B]
- [ ] T026 [US1] Viết hợp đồng 10 mục cho endpoint thay đổi (overview, tạo/sửa/nhập lô nick có `costPrice`) trong `specs/005-admin-panel/contracts/system/` và `.../inventory/`
- [ ] T027 [US1] Migration up/down/up cho T019 (SC-010)

---

## Phase 4: User Story 2 - Điều chỉnh số dư thủ công (Priority: P1)

**Goal**: Cộng/trừ ví có lý do, idempotent, có ledger và audit. **Independent Test**: cộng 50.000, trừ 20.000, trừ vượt, lặp cùng key.

- [ ] T028 [P] [US2] Unit test `AdjustBalanceDto`: `amount` > 0 và tối đa 4 chữ số thập phân, `reason` 5..500 ký tự, `direction` hợp lệ (FR-008, US2 kịch bản 4, 6)
- [ ] T029 [P] [US2] Unit test `FinanceService.adjustBalance`: cộng, trừ, thiếu tiền, lặp cùng key trả kết quả cũ, cùng key khác payload `IDEMPOTENCY_CONFLICT` (FR-009, FR-010, SC-004)
- [ ] T030 [P] [US2] Concurrency test hai lệnh trừ đồng thời tổng vượt số dư: chỉ một thành công, ví không âm (US2 kịch bản 5, SC-002)
- [ ] T031 [P] [US2] e2e `tests/admin-panel/balance-adjustment.spec.ts`: 401/403, ví/ledger/audit khớp, ví chưa tồn tại không sinh ledger mồ côi (Edge case)
- [ ] T032 [US2] `finance/dto/adjust-balance.dto.ts` (`direction`, `amount`, `reason`)
- [ ] T033 [US2] `FinanceService.adjustBalance`: `IdempotencyService.begin` scope `admin-balance-adjustment:<adminId>`, khoá ledger suy ra từ record, `purpose='ADMIN_ADJUSTMENT'`, ghi `reason`, `createdByAccountId`, audit trong cùng transaction (FR-009, R1)
- [ ] T034 [US2] Controller `finance/controllers/admin-balance.controller.ts` `POST /v1/admin/accounts/:id/balance-adjustments` đọc header `Idempotency-Key` bắt buộc, trả `INSUFFICIENT_FUNDS` 422 (FR-008, FR-010) [BLOCKED A]
- [ ] T035 [US2] Mở rộng `GET /v1/admin/wallet-ledgers`: trả `purpose`, `reason`, `createdByAccountId`, lọc theo `purpose`
- [ ] T036 [P] [US2] Test quét route: không tồn tại `PATCH`/`DELETE` nào trên ledger (FR-011)
- [ ] T037 [US2] Hợp đồng `POST_admin_accounts_id_balance-adjustments.md` và thay đổi `wallet-ledgers` trong `contracts/finance/`
- [ ] T038 [US2] Chạy `wallets/reconciliation` sau bộ test điều chỉnh, kỳ vọng không lệch (SC-002, SC-003)

---

## Phase 5: User Story 3 - Nhật ký hoạt động người dùng (Priority: P1)

**Goal**: Ghi và tra cứu hoạt động khách kèm IP, thiết bị. **Independent Test**: đăng nhập, mua, nạp bằng một khách rồi lọc log.

- [ ] T039 [P] [US3] Unit test `ActivityLogService.record`: không nhận mật khẩu/token/payload, cắt `userAgent` quá dài, lỗi ghi không ném ra ngoài (FR-014, R10)
- [ ] T040 [P] [US3] e2e `tests/admin-panel/activity-logs.spec.ts`: `LOGIN_SUCCESS`, `LOGIN_FAILED`, `PURCHASE`, `DEPOSIT` xuất hiện; lọc `action`, `accountId`, `from`, `to`, `ip`; phân trang chuẩn (US3 kịch bản 1-3)
- [ ] T041 [US3] Migration `AddUserActivityLogs` với chỉ mục `(account_id, created_at)` và `(ip_address, action, created_at)`; `account_id` cho phép null (đăng nhập sai không biết tài khoản) (FR-012)
- [ ] T042 [P] [US3] `identity/entities/user-activity-log.entity.ts` và `identity/enums/user-activity-action.enum.ts` (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `PURCHASE`, `DEPOSIT`, `PASSWORD_CHANGED`, `PROFILE_UPDATED`, `IP_AUTO_BLOCKED`, `ACCOUNT_AUTO_LOCKED`)
- [ ] T043 [US3] `identity/services/activity-log.service.ts` (`record` sau commit, `list` có bộ lọc, sắp xếp mới nhất trước), export từ `IdentityModule` (FR-012, FR-013)
- [ ] T044 [US3] Móc `AuthService` ghi `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT` dùng `@ClientMeta()` ở `auth.controller.ts`
- [ ] T045 [US3] Móc `CommerceService.checkout` ghi `PURCHASE` (sau commit, tham chiếu order) và `DepositService` ghi `DEPOSIT` (tham chiếu payment transaction) (US3 kịch bản 2)
- [ ] T046 [US3] `PASSWORD_CHANGED`/`PROFILE_UPDATED`: đối chiếu `auth.controller.ts`, hiện chưa có endpoint khách đổi mật khẩu hay hồ sơ; chỉ móc khi endpoint tồn tại, nếu không ghi vào danh sách việc chưa làm (FR-012)
- [ ] T047 [US3] `identity/dto/query-activity-log.dto.ts` và `identity/controllers/admin-activity-log.controller.ts` `GET /v1/admin/activity-logs`
- [ ] T048 [US3] Chính sách giữ log và job dọn log [BLOCKED #9] (FR-014)
- [ ] T049 [P] [US3] Test quét route: không có `PUT`/`PATCH`/`DELETE` cho activity log (US3 kịch bản 5)
- [ ] T050 [US3] Hợp đồng `GET_admin_activity-logs.md` trong `contracts/identity/`
- [ ] T051 [US3] Migration up/down/up cho T041 (SC-010)

---

## Phase 6: User Story 4 - Cài đặt hệ thống (Priority: P1)

**Goal**: API cài đặt theo nhóm, bảo trì, cooldown, VAT, secret an toàn, nội dung công khai. **Independent Test**: lưu cài đặt, bật bảo trì, lưu SMTP.

- [ ] T052 [P] [US4] Unit test schema từng nhóm `general`, `maintenance`, `purchase`, `tax`, `notice`, `content`, `smtp`, `telegram`: `vatPercent` ngoài `[0,100]`, `purchaseCooldownSeconds` ngoài `[0,3600]` → lỗi (FR-017, FR-018) [BLOCKED F]
- [ ] T053 [P] [US4] Unit test làm sạch HTML `common/utils/sanitize-html.ts`: loại `<script>`, `onerror`, `javascript:` (FR-021, R17)
- [ ] T054 [P] [US4] e2e `tests/admin-panel/settings.spec.ts`: `GET/PUT` từng nhóm, audit có diff, `smtp.password` và `telegram.botToken` chỉ trả `...Configured`, audit đã che (FR-015, FR-020, SC-006)
- [ ] T055 [P] [US4] e2e bảo trì: API công khai 503 `MAINTENANCE`; `/admin/*`, `auth/login`, webhook SePay vẫn chạy (FR-016, Edge case)
- [ ] T056 [P] [US4] e2e cooldown: hai lần mua trong 30 giây → lần hai 429 `PURCHASE_COOLDOWN`; hai request song song cùng tài khoản chỉ một qua (FR-017)
- [ ] T057 [US4] DTO theo nhóm trong `system/dto/settings/*.dto.ts` và bộ đăng ký nhóm (khai báo trường secret từng nhóm) (FR-015)
- [ ] T058 [US4] `system/controllers/admin-settings.controller.ts` `GET/PUT /v1/admin/settings/:group`; audit ghi diff đã che
- [ ] T059 [US4] `common/utils/sanitize-html.ts` dùng thư viện đã duyệt ở T003 (FR-021) [BLOCKED G]
- [ ] T060 [US4] `system/controllers/public-site.controller.ts`: `GET /v1/site/public-config`, `GET /v1/site/pages/:slug`; chỉ đọc khoá `isPublic` (FR-021)
- [ ] T061 [US4] `system/guards/maintenance.guard.ts` đăng ký `APP_GUARD`, allowlist đăng nhập, `/admin/*`, webhook thanh toán, đọc qua `SettingsService` có cache (FR-016, R8)
- [ ] T062 [US4] Cooldown trong `CommerceService.checkout`: khoá advisory theo tài khoản trong transaction, so với đơn gần nhất, trả 429 `PURCHASE_COOLDOWN` (FR-017)
- [ ] T063 [US4] Áp VAT vào giá checkout [BLOCKED #4] (FR-018); trước khi chốt chỉ lưu và hiển thị giá trị
- [ ] T064 [US4] `autoRefundOnIntegrationError`: lưu cấu hình và hàm quyết định `shouldAutoRefund`; móc thật vào worker dispatch khi worker tồn tại (R13, FR-019)
- [ ] T065 [P] [US4] Test rò rỉ: endpoint công khai không lộ khoá cài đặt nội bộ (FR-021)
- [ ] T066 [US4] Hợp đồng `GET_admin_settings_group.md`, `PUT_admin_settings_group.md`, `GET_site_public-config.md`, `GET_site_pages_slug.md` trong `contracts/system/`
- [ ] T067 [US4] Cập nhật `AdminAuditLog` hành động `SETTINGS_UPDATED` trong `audit.service.ts` nếu cần danh sách hành động

---

## Phase 7: User Story 5 - Quản lý thành viên nâng cao (Priority: P1)

**Goal**: Danh sách có số dư, tổng nạp, trạng thái; thu hồi phiên; bảo vệ admin cuối. **Independent Test**: gọi list, thu hồi phiên rồi dùng refresh token cũ.

- [ ] T068 [P] [US5] Unit test `AccountService.findAll`: `walletBalance`, `totalDeposited`, `status`, `lastActiveAt`, lọc `status` và từ khoá (FR-022)
- [ ] T069 [P] [US5] e2e `tests/admin-panel/accounts.spec.ts`: `revoke-sessions` → refresh token cũ 401; tự thu hồi có audit; `USER` 403 (FR-023)
- [ ] T070 [P] [US5] Concurrency test hai admin cùng khoá/hạ quyền nhau khi chỉ còn hai admin: luôn còn ít nhất một admin hoạt động (FR-025)
- [ ] T071 [US5] Mở rộng `identity/dto/query-account.dto.ts` và `AccountService.findAll`: join số dư ví, tổng nạp thành công, `lastActiveAt` (direct import entity, không import module finance) (FR-022) [BLOCKED E]
- [ ] T072 [US5] `AccountService.revokeAllSessions` và `POST /v1/admin/accounts/:id/revoke-sessions` trong `admin-account.controller.ts`, ghi audit (FR-023)
- [ ] T073 [US5] `assertNotLastActiveAdmin` dùng khoá dòng admin, áp cho `update` (đổi role, status) và `softDelete` (FR-025); phối hợp task T045 của [spec 004](../004-single-owner-shop/tasks.md) để không làm hai lần
- [ ] T074 [US5] Hợp đồng `GET_admin_accounts.md` (thay đổi) và `POST_admin_accounts_id_revoke-sessions.md` trong `contracts/identity/`
- [ ] T075 [US5] Reset 2FA [BLOCKED #7]: chỉ làm nếu chốt BE có 2FA; hiện `src/modules/identity` chưa có 2FA (FR-024)

---

## Phase 8: Cổng giao P1

- [ ] T076 Chạy `npm run build`, `npm run lint`, `npm test -- --runInBand` và test tích hợp DB cho US1 đến US5; so với baseline T001
- [ ] T077 Chạy `wallets/reconciliation` trên dữ liệu test sau mọi test tiền của P1 (SC-002)
- [ ] T078 Chạy test truy cập 401/403 cho mọi route admin mới của P1 (SC-001)

---

## Phase 9: User Story 6 - Nạp thủ công và bật/tắt phương thức (Priority: P2)

**Goal**: Khách gửi yêu cầu, admin duyệt/từ chối; bật/tắt SePay và thủ công. **Independent Test**: tạo, duyệt, tắt phương thức rồi thử lại.

- [ ] T079 [P] [US6] Unit test `ManualDepositService`: khoảng `[min,max]`, giới hạn `PENDING`, duyệt, từ chối cần `reason`, trạng thái đã xử lý → conflict (FR-026, FR-028, FR-032)
- [ ] T080 [P] [US6] Concurrency test hai admin cùng duyệt một yêu cầu: một thành công, một `409`, ví cộng một lần (Edge case, SC-004)
- [ ] T081 [P] [US6] e2e `tests/admin-panel/manual-deposit.spec.ts`: US6 kịch bản 1-7, phương thức tắt → 403 `PAYMENT_METHOD_DISABLED`
- [ ] T082 [P] [US6] Test duyệt thủ công và callback SePay cùng khoản; `reconcile` không lệch (Edge case)
- [ ] T083 [US6] Migration `AddManualDepositRequests` (`status`, `reviewed_by`, `review_reason`, `ledger_id`, chỉ mục `(account_id, status)`)
- [ ] T084 [P] [US6] `finance/entities/manual-deposit-request.entity.ts` và `finance/enums/manual-deposit-status.enum.ts` (`PENDING`, `APPROVED`, `REJECTED`)
- [ ] T085 [US6] Nhóm cài đặt `payment` (bật/tắt, min, max, hướng dẫn cho `SEPAY` và `MANUAL`) qua `SettingsService`; `DepositService.create` và `getConfig` đọc nhóm này; webhook SePay của giao dịch đã tạo vẫn xử lý (FR-030, FR-031)
- [ ] T086 [US6] `ManualDepositService.create`: kiểm số tiền, `proofUrl` https, giới hạn `PENDING`, idempotency (FR-026, FR-032) [BLOCKED #13]
- [ ] T087 [US6] `ManualDepositService.approve`: khoá dòng yêu cầu, đổi trạng thái có điều kiện `WHERE status='PENDING'`, `FinanceService.credit` với `purpose='MANUAL_DEPOSIT'`, `refType='MANUAL_DEPOSIT_REQUEST'`, audit; không gọi ngoài trong transaction (FR-027)
- [ ] T088 [US6] `ManualDepositService.reject` bắt buộc `reason` (FR-028); `list` lọc `status`, `accountId`, khoảng ngày (FR-029)
- [ ] T089 [US6] Controller khách `POST/GET /v1/deposits/manual` và admin `GET /v1/admin/manual-deposits`, `GET /:id`, `POST /:id/approve`, `POST /:id/reject`, `GET/PUT /v1/admin/payment-methods`
- [ ] T090 [US6] Cập nhật `GET /v1/deposits/config` hiển thị phương thức bật và hướng dẫn (FR-030)
- [ ] T091 [US6] Ghi nhật ký hoạt động `DEPOSIT` khi duyệt thủ công (US3)
- [ ] T092 [US6] Hợp đồng nạp thủ công, payment-methods, `deposits/config` (thay đổi) trong `contracts/finance/`
- [ ] T093 [US6] Đặt giá trị mặc định min/max và giới hạn `PENDING` [BLOCKED #13]
- [ ] T094 [US6] Migration up/down/up cho T083 (SC-010)

---

## Phase 10: User Story 7 - Chặn IP và chống brute force (Priority: P2)

**Goal**: Chặn IP thủ công và tự động, khoá tài khoản tạm. **Independent Test**: đăng nhập sai nhiều lần, kiểm IP bị khoá, gỡ rồi vào lại.

- [ ] T095 [P] [US7] Unit test hàm thuần `identity/login-throttle.ts` (đếm trong cửa sổ 15 phút, ngưỡng IP và tài khoản) (FR-035, FR-036)
- [ ] T096 [P] [US7] e2e `tests/admin-panel/brute-force.spec.ts`: lần sai thứ 10 theo IP → khoá; lần sai thứ 5 theo tài khoản → khoá tạm; đúng mật khẩu khi đang khoá vẫn bị từ chối; gỡ IP có hiệu lực ngay (SC-007)
- [ ] T097 [P] [US7] e2e `blocked-ips`: thêm IP sai định dạng 422, IP bị chặn nhận 403 `IP_BLOCKED` ở API công khai, gỡ đơn và hàng loạt (US7 kịch bản 1, 5)
- [ ] T098 [P] [US7] Test thông báo lỗi đăng nhập giống nhau cho tài khoản không tồn tại, sai mật khẩu, đang bị khoá (FR-037) [BLOCKED C]
- [ ] T099 [US7] Migration `AddSecuritySettingsAndBlockedIps`: `blocked_ips`, `accounts.failed_login_count`, `accounts.locked_until`
- [ ] T100 [P] [US7] `identity/entities/blocked-ip.entity.ts` và enum `BlockedIpSource` (`MANUAL`, `AUTO`); cập nhật `account.entity.ts`
- [ ] T101 [US7] `BlockedIpService` CRUD, kiểm IP hợp lệ, bulk gỡ, cache có vô hiệu hoá (FR-033)
- [ ] T102 [US7] `identity/guards/ip-block.guard.ts` đăng ký `APP_GUARD` trong `IdentityModule`, chạy trước guard bảo trì; admin cũng bị chặn như mọi IP (FR-034, US7 kịch bản 6)
- [ ] T103 [US7] Nhóm cài đặt `security` (`maxFailedLoginsPerIp`, `maxFailedLoginsPerAccount`, `windowMinutes`, `accountLockMinutes`) (FR-035, FR-036) [BLOCKED F]
- [ ] T104 [US7] `LoginThrottleService`: đếm `LOGIN_FAILED` theo IP từ nhật ký (T043), tự chặn IP khi vượt ngưỡng, khoá tài khoản bằng cập nhật nguyên tử, tích hợp `AuthService.login` (FR-035, FR-036)
- [ ] T105 [US7] Ghi nhật ký và audit cho mọi lần khoá tự động (FR-037)
- [ ] T106 [US7] Giới hạn OTP sai và quên mật khẩu theo IP [BLOCKED D]: BE chưa có hai tính năng này
- [ ] T107 [US7] `admin-blocked-ip.controller.ts`: `GET/POST /v1/admin/blocked-ips`, `DELETE /:id`, `POST /bulk-delete`
- [ ] T108 [US7] Danh sách IP cho phép của admin [BLOCKED #11]
- [ ] T109 [US7] Hợp đồng blocked-ips và thay đổi `POST /auth/login` trong `contracts/identity/`
- [ ] T110 [US7] Migration up/down/up cho T099 (SC-010)

---

## Phase 11: User Story 8 - Khuyến mãi nạp (Priority: P2)

**Goal**: Mốc nạp cộng thêm phần trăm, một dòng ledger riêng. **Independent Test**: mốc 100.000 → 5%, nạp 200.000.

- [ ] T111 [P] [US8] Unit test `computeDepositBonus`: chọn mốc cao nhất, làm tròn xuống đồng, dưới mốc thấp nhất không thưởng (FR-040) [BLOCKED #6 cho cách chọn mốc]
- [ ] T112 [P] [US8] Test tích hợp nạp SePay 200.000: ví +210.000, đúng 2 dòng ledger; callback lặp không thêm dòng (FR-039, SC-008)
- [ ] T113 [P] [US8] e2e CRUD mốc: `bonusPercent` ngoài `(0,100]` → 422, trùng `minAmount` → 409 (FR-038)
- [ ] T114 [US8] Migration `AddDepositPromotionTiers` (`min_amount` unique, `bonus_percent`, `active`, check)
- [ ] T115 [P] [US8] `finance/entities/deposit-promotion-tier.entity.ts` và hàm thuần `finance/deposit-bonus.ts`
- [ ] T116 [US8] `DepositPromotionService` và `admin-deposit-promotion.controller.ts` CRUD `/v1/admin/deposit-promotions` (FR-038)
- [ ] T117 [US8] Móc thưởng vào `DepositService` khi nạp SePay thành công: cùng transaction với dòng nạp, khoá idempotency `deposit-bonus:<paymentTransactionId>`, `refType` tham chiếu dòng nạp (FR-039)
- [ ] T118 [US8] Áp thưởng cho nạp thủ công [BLOCKED #6] (FR-040)
- [ ] T119 [US8] `GET /v1/deposits/config` trả danh sách mốc đang bật để hiển thị
- [ ] T120 [US8] Hợp đồng `deposit-promotions` trong `contracts/finance/`
- [ ] T121 [US8] Migration up/down/up cho T114 (SC-010)

---

## Phase 12: User Story 9 - Kho hàng loạt, giới hạn mua, ưu tiên bán (Priority: P2)

**Goal**: Xoá/chuyển hàng loạt, xuất kho, min/max, thứ tự bán. **Independent Test**: nhập 5 item rồi bulk-delete, bulk-move, export; mua theo từng chế độ.

- [ ] T122 [P] [US9] Unit test logic bulk: tách `processed` và `skipped` kèm lý do cho `SOLD`, `RESERVED`, biến thể đích không tồn tại (FR-041, FR-042)
- [ ] T123 [P] [US9] Concurrency test: bulk delete cùng lúc checkout trên một item, không bao giờ xoá `SOLD` (BIZ-10)
- [ ] T124 [P] [US9] e2e `tests/admin-panel/inventory-bulk.spec.ts`: 500 item dưới 5 giây (SC-009), xuất che payload mặc định, `includePayload=true` có audit không chứa nội dung, route `export` không bị `:id` bắt (R16)
- [ ] T125 [P] [US9] e2e giới hạn mua `PURCHASE_QUANTITY_OUT_OF_RANGE` và `sellOrder` `OLDEST_FIRST`/`NEWEST_FIRST` (FR-044, FR-045)
- [ ] T126 [US9] Migration `AddProductPurchaseRules` (`min_purchase_qty`, `max_purchase_qty`, `sell_order`, check `max >= min`)
- [ ] T127 [US9] `catalog/entities/product.entity.ts`, `catalog/dto/product.dto.ts` thêm ba trường, validate; trả ở API admin và công khai chỉ khi cần cho FE (FR-044, FR-045)
- [ ] T128 [US9] `CommerceService.checkout` kiểm số lượng, lỗi 422 `PURCHASE_QUANTITY_OUT_OF_RANGE` (FR-044)
- [ ] T129 [US9] `InventoryService.reserveForOrderItem` nhận `sellOrder` (`ORDER BY created_at ASC|DESC`), giữ khoá `pessimistic_write` (FR-045)
- [ ] T130 [US9] `InventoryService.bulkDelete`: cập nhật có điều kiện `AVAILABLE → VOID` (kho không có cột xoá mềm, trạng thái `VOID` đã có trong `assertTransition`), tối đa 500 id (FR-041) [cần xác nhận cách hiểu "xoá mềm"]
- [ ] T131 [US9] `InventoryService.bulkMove` đổi `product_variant_id` cho item `AVAILABLE`, kiểm biến thể đích (FR-042)
- [ ] T132 [US9] `InventoryService.export` theo luồng `txt|csv`, giới hạn dòng, audit trước khi trả dữ liệu khi `includePayload=true`, dùng `common/utils/csv.ts` (FR-043) [BLOCKED #10]
- [ ] T133 [US9] `GET /v1/admin/products/export` CSV không chứa payload (FR-046)
- [ ] T134 [US9] Controller: `POST /v1/admin/inventory-items/bulk-delete`, `.../bulk-move`, `GET .../export` (khai báo trước `:id`) và `GET /v1/admin/products/export` (trước `products/:id`); DTO `ids` UUID tối đa 500 (R16)
- [ ] T135 [US9] Hợp đồng bulk-delete, bulk-move, export, products/export trong `contracts/inventory/` và `contracts/catalog/`
- [ ] T136 [US9] Migration up/down/up cho T126 (SC-010)

---

## Phase 13: User Story 10 - Top bán chạy và trạng thái job (Priority: P2)

**Goal**: Báo cáo top sản phẩm và danh sách job nền. **Independent Test**: gọi `reports/top-products` và `jobs`.

- [ ] T137 [P] [US10] Unit/tích hợp test truy vấn top: sắp xếp giảm dần theo số lượng, kèm doanh thu và lợi nhuận, lọc `period`, `limit` (FR-047)
- [ ] T138 [P] [US10] e2e `tests/admin-panel/jobs.spec.ts`: job chưa chạy `lastRunAt = null`, `lastError` đã che (FR-048)
- [ ] T139 [US10] Migration `AddJobStatuses` (`name` unique, `last_run_at`, `last_status`, `last_error`, `interval_seconds`)
- [ ] T140 [P] [US10] `system/entities/job-status.entity.ts` và `JobRegistryService.report(name, status, error?)` (che lỗi bằng `redactSecrets`)
- [ ] T141 [US10] Móc `DepositService.autoSync` (đối soát SePay) báo trạng thái; móc thêm worker email (T179) và worker outbox khi có (FR-048)
- [ ] T142 [US10] `GET /v1/admin/jobs` và `GET /v1/admin/reports/top-products` trong `admin-system.controller.ts`
- [ ] T143 [US10] Hợp đồng `GET_admin_jobs.md`, `GET_admin_reports_top-products.md` trong `contracts/system/`
- [ ] T144 [US10] Migration up/down/up cho T139 (SC-010)

---

## Phase 14: Cổng giao P2

- [ ] T145 Chạy build, lint, test, test tích hợp DB cho US6 đến US10
- [ ] T146 Chạy toàn bộ concurrency và idempotency test (adjust, duyệt nạp, bulk, bonus) và `wallets/reconciliation` (SC-002, SC-004, SC-008)
- [ ] T147 Chạy test truy cập 401/403 cho mọi route admin mới của P2 (SC-001)

---

## Phase 15: User Story 11 - Blog và chuyên mục (Priority: P3)

**Goal**: Đăng bài hướng dẫn phục vụ SEO. **Independent Test**: CRUD admin, khách đọc bài `PUBLISHED`.

- [ ] T148 [P] [US11] e2e `tests/admin-panel/blog.spec.ts`: slug trùng 409, `DRAFT` khách 404, xoá chuyên mục còn bài 409, HTML bị làm sạch (US11 kịch bản 1-4)
- [ ] T149 [US11] Migration `AddBlog` (`blog_categories`, `blog_posts`, `slug` unique, `view_count`)
- [ ] T150 [P] [US11] Module `blog/` gồm entity `BlogPost`, `BlogCategory`, enum `BlogPostStatus`, đăng ký trong `AppModule`
- [ ] T151 [US11] Service và controller admin CRUD `/v1/admin/blog-posts`, `/v1/admin/blog-categories` (FR-049); dùng `common/utils/slug.ts` và `sanitize-html`
- [ ] T152 [US11] Controller công khai `GET /v1/blog/posts`, `GET /v1/blog/posts/:slug`, `GET /v1/blog/categories`, `POST /v1/blog/posts/:slug/view` tăng `view_count` bằng `UPDATE ... SET view_count = view_count + 1` (FR-050)
- [ ] T153 [US11] Hợp đồng blog trong `contracts/blog/`
- [ ] T154 [US11] Migration up/down/up cho T149 (SC-010)

---

## Phase 16: User Story 12 - Affiliate riêng của shop (Priority: P3)

**Goal**: Link giới thiệu, hoa hồng trên tiền nạp, rút hoa hồng. **Independent Test**: A giới thiệu B, B nạp 100.000 với 5%, A rút, admin duyệt.

- [ ] T155 [P] [US12] Unit test hàm thuần `affiliate/commission.ts` (làm tròn xuống đồng, không âm) (FR-053)
- [ ] T156 [P] [US12] e2e `tests/admin-panel/affiliate.spec.ts`: hoa hồng 5.000 một lần cho mỗi giao dịch nạp, tự giới thiệu không có hoa hồng, rút dưới `minWithdrawAmount` hoặc vượt khả dụng → 422, duyệt idempotent, từ chối cần `reason` (US12 kịch bản 1-4) [BLOCKED #5]
- [ ] T157 [P] [US12] Concurrency test: hai admin duyệt cùng yêu cầu rút, hai callback nạp trùng → hoa hồng và số trừ không nhân đôi (FR-053, FR-054)
- [ ] T158 [P] [US12] Test tĩnh: module `affiliate/` không import `cashback/` hay `sellers/`, không đọc/ghi bảng cashback (FR-051, US12 kịch bản 6)
- [ ] T159 [US12] Migration `AddAffiliate` (4 bảng + `accounts.referred_by_affiliate_link_id`, unique hoa hồng theo giao dịch nạp)
- [ ] T160 [P] [US12] Module `affiliate/` gồm entity `AffiliateLink`, `AffiliateClick`, `AffiliateCommission` (sổ: trước, đổi, sau, lý do), `AffiliateWithdrawal`, enum trạng thái
- [ ] T161 [US12] Nhóm cài đặt `affiliate` (`enabled`, `commissionPercent`, `minWithdrawAmount`) (FR-052) [BLOCKED F]
- [ ] T162 [US12] `AffiliateLinkService`: tạo link, ghi click công khai, `POST /auth/register` nhận `affiliateCode` tuỳ chọn (không đổi hành vi khi thiếu) (FR-051)
- [ ] T163 [US12] Ghi hoa hồng khi nạp thành công, idempotent theo giao dịch nạp, chặn tự giới thiệu (FR-053) [BLOCKED #5]
- [ ] T164 [US12] Yêu cầu rút của khách: kiểm tối thiểu và khả dụng (FR-054)
- [ ] T165 [US12] Admin duyệt (idempotent, trừ khả dụng không âm) và từ chối có `reason`; đích rút ra ngoài hay vào ví qua `AFFILIATE_PAYOUT` (FR-054, FR-055) [BLOCKED #5]
- [ ] T166 [US12] Xử lý khi nạp bị hoàn (FR-053) [BLOCKED #5]
- [ ] T167 [US12] Controller khách `/v1/affiliate/*` và admin `/v1/admin/affiliate/*`
- [ ] T168 [US12] Hợp đồng affiliate trong `contracts/affiliate/` và thay đổi `POST /auth/register`
- [ ] T169 [US12] Migration up/down/up cho T159 (SC-010)

---

## Phase 17: User Story 13 - Email campaign (Priority: P3)

**Goal**: Soạn và gửi chiến dịch bất đồng bộ qua hàng đợi. **Independent Test**: tạo chiến dịch 3 người nhận, worker gửi, tiến trình `3/3`.

- [ ] T170 [P] [US13] Unit test chọn người nhận (`ALL`, `HAS_DEPOSITED`, loại người đã từ chối) và chính sách thử lại tối đa 3 lần (FR-057, FR-058)
- [ ] T171 [P] [US13] e2e `tests/admin-panel/email-campaign.spec.ts`: thiếu SMTP → 409 `SMTP_NOT_CONFIGURED`; `start` tạo hàng đợi, không gửi trong request; tiến trình `total/sent/failed` (US13 kịch bản 1-5)
- [ ] T172 [P] [US13] Test tích hợp worker với mailer giả: `FOR UPDATE SKIP LOCKED`, thư lỗi thử lại 3 lần rồi `FAILED`, chiến dịch vẫn tiếp tục, không gọi SMTP trong DB transaction (FR-056)
- [ ] T173 [US13] Migration `AddEmailCampaigns` (`email_campaigns`, `email_queue_items`, `accounts.email_marketing_opt_out`)
- [ ] T174 [P] [US13] Module `email-campaign/` gồm entity `EmailCampaign`, `EmailQueueItem`, enum trạng thái (`DRAFT`, `RUNNING`, `COMPLETED`, `FAILED`)
- [ ] T175 [US13] `MailerService` đọc SMTP từ `SettingsService` (secret giải mã tại chỗ, không log) (FR-020, FR-056) [BLOCKED G]
- [ ] T176 [US13] `EmailCampaignService` CRUD và `start` (tạo hàng đợi theo lô, đổi trạng thái `RUNNING`) (FR-056)
- [ ] T177 [US13] Worker gửi thư theo mẫu `setInterval` của `DepositService`, tắt khi `NODE_ENV=test`, báo `JobRegistryService` (T140)
- [ ] T178 [US13] Cột `email_marketing_opt_out` và endpoint khách bật/tắt nhận email (FR-058) [BLOCKED H]
- [ ] T179 [US13] Controller admin `/v1/admin/email-campaigns` và `POST /:id/start`
- [ ] T180 [US13] Hợp đồng email-campaign trong `contracts/email-campaign/`
- [ ] T181 [US13] Migration up/down/up cho T173 (SC-010)

---

## Phase 18: User Story 14 - Ngôn ngữ, tiền tệ hiển thị, giao diện (Priority: P3)

**Goal**: Cấu hình hiển thị, không đổi nghiệp vụ tiền. **Independent Test**: thêm `USD` tỉ giá 25000, giá quy đổi tham khảo, ví và đơn vẫn `VND`.

- [ ] T182 [P] [US14] Unit test `Currency`: `rateToVnd > 0`, `code` duy nhất, chỉ một `isDefault`; URL branding chỉ nhận `https` (FR-059, FR-061)
- [ ] T183 [P] [US14] e2e `tests/admin-panel/display.spec.ts`: CRUD tiền tệ/ngôn ngữ, checkout và ví luôn `VND` dù chọn tiền tệ khác (US14 kịch bản 2)
- [ ] T184 [US14] Migration `AddCurrenciesAndLanguages` (partial unique `is_default`)
- [ ] T185 [P] [US14] `system/entities/currency.entity.ts`, `language.entity.ts`, service và controller admin `/v1/admin/currencies`, `/v1/admin/languages` (FR-059, FR-060)
- [ ] T186 [US14] Nhóm cài đặt `branding` (`logoLightUrl`, `logoDarkUrl`, `faviconUrl`, `bannerUrls[]`) (FR-061) [BLOCKED F]
- [ ] T187 [US14] `GET /v1/site/public-config` trả thêm tiền tệ, ngôn ngữ, branding đang bật
- [ ] T188 [US14] Hợp đồng currencies, languages trong `contracts/system/`
- [ ] T189 [US14] Migration up/down/up cho T184 (SC-010)

---

## Phase 19: Polish và cắt ngang

- [ ] T190 [P] Test quét route: mọi route `/api/v1/admin/*` mới trả 401 cho guest và 403 cho `USER` (`tests/security/rbac-admin-panel.spec.ts`) (FR-001, SC-001)
- [ ] T191 [P] Test redaction tổng hợp: response, audit, log, file xuất mặc định không chứa `encryptedPayload`, mật khẩu SMTP, token Telegram (`tests/security/redaction-admin-panel.spec.ts`) (SC-006)
- [ ] T192 Chạy toàn bộ `npm run build`, `npm run lint`, `npm test -- --runInBand`, test tích hợp PostgreSQL và migration up/down/up của cả 12 migration (SC-010)
- [ ] T193 Cập nhật [api-index.md](../000-foundation/contracts/api-index.md), [structure-be.md](../000-foundation/contracts/structure-be.md), [entities.md](../000-foundation/contracts/entities.md) cho module, entity, endpoint mới (việc của mảng foundation, không làm trong mảng 005)
- [ ] T194 Đồng bộ [hợp đồng dashboard hiện có](../003-platform/contracts/system/GET_admin_dashboard_overview.md) sau khi chốt T025 (mảng 003)
- [ ] T195 Chạy `node scripts/check-specs-links.mjs specs/005-admin-panel` và sửa link gãy

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 (chặn mọi story) → Phase 3 đến 7 (P1) → Phase 8 (cổng P1) → Phase 9 đến 13 (P2) → Phase 14 (cổng P2) → Phase 15 đến 18 (P3) → Phase 19
- US1 làm đầu tiên để đơn mới có snapshot giá vốn; US1 đến US5 sau Phase 2 có thể song song theo người
- US3 (T043) trước US7 (T104); US4 (T011, T061) trước US6 (T085) và US13 (T175); T009, T010 trước US2, US6, US8, US12
- US8 (T117) và US12 (T163) cùng móc vào `DepositService`: làm tuần tự để tránh xung đột file
- T141 chờ T140; T177 chờ T140
- Task có `[BLOCKED #n]` không bắt đầu phần bị chặn cho tới khi chủ dự án chốt; phần còn lại của story vẫn làm được
- Trong mỗi story: test viết trước và fail → migration → entity → service → controller → hợp đồng → up/down/up

---

## Phase 20: Chặng 1 — Dọn dẹp & Sửa lỗi nền (QĐ 1, 2, 5)

- [X] T196 [US1, US5] Sửa cấu hình Jest (`package.json` / `tsconfig.spec.json`) để hết lỗi `ReferenceError: exports is not defined` ở `@nestjs/bull` và dọn lỗi `npm run lint` toàn bộ BE (`src/`, `test/`). _(Done: bỏ `--experimental-vm-modules` trong `package.json`, dọn 93 lỗi ESLint/Prettier -> `npm run lint` 0 errors, `npm test` 48 passed / 3 skipped / 0 failed)_
- [X] T197 [US1] Gỡ hoàn toàn module `seasons`, `packages`, `ProductTestCampaign` (`analytics`), `coupon-season`/`coupon-package` (`coupons`), và mọi `seasonId`/`packageId`/`applicableSeasonIds`/`applicablePackageIds` trong `pricing`, `purchase`, `analytics`, `buff-tuong-tac`, `common/dto/buff-tuong-tac.dto.ts`, `seeds`, `swagger-tags.ts`, `app.module.ts` (`BIZ-UI-06`). _(Done: xóa `seasons/`, `packages/`, `product-test-campaign.entity.ts`, `test-campaign-status.enum.ts`, `coupon-season.entity.ts`, `coupon-package.entity.ts`, dọn tham chiếu toàn BE, `npm run build` & `npm test` pass)_
- [X] T198 [US1] Viết migration mới `src/database/migrations/1796800000000-RemoveSeasonsPackagesAndTestCampaigns.ts` drop bảng/cột/FK/index/enum của `seasons`, `packages`, `package_products`, `product_test_campaigns`, `coupon_seasons`, `coupon_packages` và upsert 2 danh mục cố định (`san-pham-tiktok`, `san-pham-buff-tuong-tac`); kiểm thử `up/down/up` trên DB test (`NODE_ENV=test`) (Hiến pháp IV). _(Done: tạo `1796800000000-RemoveSeasonsPackagesAndTestCampaigns.ts`, kiểm chứng `migration:run` -> `migration:revert` -> `migration:run` trên `NODE_ENV=test`, `npm run build` & `npm run lint` 0 errors)_
- [X] T199 [P] [US1] FE QĐ 1: Gỡ `AdminSeasonsPage`, `AdminPackagesPage`, `AdminTestCampaignsPage`, route, menu, API/model/labels liên quan và `seasonId`/`packageId` ở Profit/Purchase/VoucherScopeModal (giữ nguyên `AdminBuffPackageModal`, `AdminBuffPricingCard`, `AdminChungSucPage`) (`BIZ-UI-06`). (Verified: `pnpm lint` + `pnpm build` PASS)
- [X] T200 [P] [US1] FE QĐ 2: Sửa `AdminCatalogPage.tsx` chỉ quản lý Sản phẩm TikTok (ẩn `buff-*`), bỏ tab/CRUD danh mục (`BIZ-UI-01`, `BIZ-UI-02`). (Verified: `pnpm lint` + `pnpm build` PASS)
- [X] T201 [P] [US1] FE QĐ 5a: Gỡ chữ "SePay" hiển thị khỏi mọi trang/component phía khách (giữ nguyên `/admin/*` và biến/API nội bộ) (`BIZ-UI-05`). (Verified: grep 0 hits non-admin UI + `pnpm build` PASS)
- [X] T202 [P] [US1] FE QĐ 5b: Tạo component dùng lại `ShortId` (`5 ký tự đầu + .... + 4 ký tự cuối` + nút Copy) và áp dụng cho mọi trang admin có ID dài (`BIZ-UI-04`). (Verified: `src/components/ShortId/ShortId.tsx` + `pnpm build` PASS)
- [X] T203 [P] [US1] FE QĐ 5c: Rà soát mọi `src/pages/admin/*.tsx` đảm bảo thứ tự render `loading -> error -> empty -> data` (không render đồng thời `AdminError` và `AdminEmpty`, sửa dứt điểm `AdminOrdersPage.tsx`) (`BIZ-UI-07`). (Verified: `pnpm lint` + `pnpm build` PASS)
- [X] T204 [P] [US1] FE QĐ 5d: Cập nhật `AdminVouchersPage.tsx` tự sinh mã voucher mặc định + nút sinh lại mã và thêm placeholder cho ô Tên (`BIZ-UI-04`). (Verified: `pnpm lint` + `pnpm build` PASS)
- [X] T205 [US1] FE nối lại `AdminOrdersPage.tsx` dùng `paymentMethod`/`paidAt`/`email` thật từ BE, đồng bộ `adminExtendedApi.ts` với các endpoint đã bọc `createApiResponse`, và cập nhật `MMO_Shopping_FE/docs/admin-api-mapping.md`. (Verified: `pnpm lint` + `pnpm build` PASS)
