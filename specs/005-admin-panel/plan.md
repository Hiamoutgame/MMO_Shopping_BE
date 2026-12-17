# Implementation Plan: Trang quản trị toàn quyền cho chủ shop

**Branch**: `005-admin-panel` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-admin-panel/spec.md`

## Summary

Mảng này bổ sung cho `ADMIN` (chủ shop) các công cụ vận hành còn thiếu theo mẫu
[yetistore1st](../../docs/research/admin-panel-yetistore1st-2026-12-05.md): lợi nhuận và giá vốn,
điều chỉnh số dư, nhật ký hoạt động, cài đặt hệ thống, quản lý thành viên, nạp thủ công, chống
brute force, khuyến mãi nạp, thao tác kho hàng loạt, báo cáo và job, rồi tới blog, affiliate, email
campaign, tiền tệ/giao diện. Role vẫn chỉ `USER`/`ADMIN`; không thêm STAFF hay ma trận quyền.
Nghiệp vụ nền: [Bối cảnh nghiệp vụ](../../docs/business/admin-panel.md).

Hướng kỹ thuật: tái dùng tối đa module hiện có (`identity`, `finance`, `commerce`, `catalog`,
`inventory`, `system`), mọi thay đổi tiền đi qua `FinanceService.credit/debit` (ledger append-only,
khoá dòng ví) và `IdempotencyService`; chỉ tạo module mới cho ba nhóm P3 độc lập (`blog`,
`affiliate`, `email-campaign`). Giao theo ba đợt P1, P2, P3; mỗi đợt có migration riêng, hợp đồng
API riêng và test truy cập admin.

**Hiện trạng đã đối chiếu trong mã nguồn (05/12/2026)**

| Hạng mục | Trạng thái | Căn cứ |
| --- | --- | --- |
| `GET /admin/dashboard/overview`, `reports/summary`, `audit-logs` | Có, chưa có giá vốn/lợi nhuận; mốc hiện là `last24Hours`/`last30Days` | `system/services/system-query.service.ts`, `admin-system.controller.ts` |
| `SystemSetting` (key unique, `value` jsonb, `isPublic`) | Có entity, chưa có service hay API | `system/entities/system-setting.entity.ts` |
| `AdminAuditLog`, `AuditService.log` | Có; `redactSecrets` che khoá chứa `password`, `token`, `secret`, `payload`... | `system/services/audit.service.ts`, `common/utils/redact.ts` |
| Ledger `WalletTransaction` | `type` chỉ `CREDIT`/`DEBIT`; loại nghiệp vụ nằm ở cột `purpose` (varchar); `idempotency_key` unique toàn cục; check `balance_after >= 0` | `finance/entities/wallet-transaction.entity.ts` |
| `FinanceService.credit/debit` | Khoá ví, tự trả lại dòng cũ khi trùng key; thiếu số dư ném `INSUFFICIENT_BALANCE` (400) | `finance/services/finance.service.ts` |
| `FinanceService.reconcile` | Đối soát số dư với ledger, mỗi nạp có đúng một dòng ledger | `finance.service.ts` |
| Nạp SePay | Có, cấu hình min/max từ env; `GET /deposits/config` chưa có bật/tắt | `finance/services/deposit.service.ts` |
| Checkout lấy hàng | `reserveForOrderItem` đã `ORDER BY createdAt ASC` với khoá `pessimistic_write`; chưa có `sellOrder` | `inventory/services/inventory.service.ts` |
| Giá vốn | `InventoryItem` chưa có `costPrice`; `OrderItem` chưa có `totalCost` | `inventory/entities/inventory-item.entity.ts`, `commerce/entities/order-item.entity.ts` |
| Auth | Có register/login/refresh/logout/logout-all/me; chưa có quên mật khẩu, OTP, 2FA | `identity/controllers/auth.controller.ts` |
| `AuthSession` | Có `ipAddress`, `userAgent`, `revokedAt` | `identity/entities/auth-session.entity.ts` |
| `trust proxy` | Bật bằng biến `TRUST_PROXY` | `src/main.ts` |
| `OutboxService` | Chỉ có `enqueue`; chưa thấy worker xử lý outbox trong `src/` | `system/services/outbox.service.ts` |
| Job nền | Chỉ có `setInterval` đối soát SePay trong `DepositService`; không có `@nestjs/schedule` | `deposit.service.ts` |
| Thư viện | Chưa có `nodemailer`, bộ làm sạch HTML, rate limiter | `package.json` |

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js); Markdown cho tài liệu

**Primary Dependencies**: NestJS 11, TypeORM, `class-validator`, `class-transformer`, `@nestjs/swagger`;
mới (cần duyệt thêm): thư viện gửi mail (US13), thư viện làm sạch HTML (US4, US11), tuỳ chọn
`@nestjs/schedule` cho job nền

**Storage**: PostgreSQL (TypeORM code-first, `synchronize: false`, tiền `numeric(19,4)`); 12 migration
mới, mỗi migration kèm `down`

**Testing**: Jest (`npm test -- --runInBand`), `npm run build`, `npm run lint`; test tích hợp cần
`TEST_DATABASE_URL`; e2e theo `tests/` (auth, security, commerce); concurrency test cho ví và kho

**Target Platform**: Linux server (Docker Compose, Neon, sau reverse proxy có `TRUST_PROXY`)

**Project Type**: web-service (backend modular monolith); FE admin làm riêng ở repo `MMO_Shopping_FE`

**Performance Goals**: SC-009 (bulk 500 item dưới 5 giây); guard chặn IP và bảo trì không thêm quá 1
truy vấn DB cho mỗi request nhờ cache ngắn hạn trong bộ nhớ; không đặt ngưỡng khác. [NEEDS CLARIFICATION: chưa có số liệu tải thật.]

**Constraints**: Không sửa migration cũ; tiền không dùng số thực JS (dùng `common/utils/money.ts`);
không gọi SMTP/HTTP trong DB transaction; payload kho và secret không lộ; mọi route admin qua
`JwtAuthGuard` + `RolesGuard('ADMIN')`; không đụng `cashback`, `sellers`, `buff-tuong-tac`

**Scale/Scope**: 14 user story; 61 FR; 12 migration; 3 module mới; 81 endpoint (67 mới, 14 thay đổi; xem
[hợp đồng](contracts/api-admin-panel.md)); 195 task

## Constitution Check

GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.

Đối chiếu [Hiến pháp](../../.specify/memory/constitution.md) (Version 1.0.0).

| # | Nguyên tắc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | FR-001, FR-002, FR-025; mọi route `/admin/*` dùng guard ADMIN; test truy cập 401/403 từng route (SC-001); route khách (nạp thủ công, affiliate) kiểm tra chủ sở hữu | **PASS** |
| II | Tiền và hàng nhất quán trong transaction | FR-008..011, 027, 039, 054: mọi ghi tiền qua `FinanceService`, khoá ví, `Idempotency-Key`; bulk kho dùng `UPDATE ... WHERE status='AVAILABLE'`; SMTP chỉ gọi ở worker sau commit (FR-056) | **PASS có điều kiện**: phải sửa `reconcile` và khoá idempotency (xem Rủi ro R1, R2) |
| III | Dữ liệu nhạy cảm không lộ | FR-014, 020, 043: secret mã hoá bằng `CryptoService`, response chỉ `...Configured`, audit che; xuất payload kho có audit không ghi nội dung | **PASS có điều kiện**: cần thêm khoá `botToken`, `smtp` vào danh sách che và test redaction (SC-006) |
| IV | Schema đổi bằng migration | 12 migration mới, không sửa migration cũ, kiểm up/down/up (SC-010); ràng buộc check, unique, partial index khai báo ngay trong migration | **PASS (cam kết)** |
| V | Phân tầng module và helper | Module mới tách riêng; guard chặn IP đặt ở `identity`, guard bảo trì đặt ở `system` để không tạo vòng import (`system` đã import `identity`); helper thuần cho tính khuyến mãi, hoa hồng, làm tròn, kỳ báo cáo | **PASS** |
| VI | API contract có kiểm soát | [Hợp đồng chỉ mục](contracts/api-admin-panel.md) lập trước khi code; mỗi endpoint mới sẽ có file 10 mục riêng khi triển khai (task cuối mỗi story) | **PASS có điều kiện** |
| VII | Bằng chứng trước khi khẳng định | Plan đối chiếu mã nguồn ở bảng trên; mọi điểm chưa chốt giữ ở "Phụ thuộc quyết định"; không ghi "đã làm" khi chưa chạy | **PASS** |

### Ràng buộc kỹ thuật và quy trình

| # | Hạng mục | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| R1 | Stack NestJS + TypeORM + PostgreSQL | Technical Context | **PASS** |
| R3 | Migration up/down/up | Task cuối mỗi story có migration | **PASS (kế hoạch)** |
| R4 | Concurrency test ví và kho | T030, T070, T080, T123, T157 | **PASS (kế hoạch)** |
| R5 | Idempotency test | T029, T031, T112, T156 | **PASS (kế hoạch)** |
| R6 | Access-control test | T078, T147, T190 (cuối P1, P2 và Phase 19) | **PASS (kế hoạch)** |
| R7 | Secret redaction test | T012, T054, T191 | **PASS (kế hoạch)** |
| W1-W5 | Spec, plan, tasks, contracts trong `specs/005-admin-panel/` | Không sửa `docs/`, `000-foundation` | **PASS** |

**Kết luận Constitution Check**: PASS có điều kiện (nguyên tắc II, III, VI). Điều kiện đã có task
tương ứng; không có vi phạm cần ghi vào Complexity Tracking.

## Quyết định về module và dữ liệu

### Mỗi tính năng thuộc module nào

| Story | Tính năng | Module (thư mục dưới `src/modules/`) | Thay đổi chính |
| :-- | :-- | :-- | :-- |
| US1 | Giá vốn, snapshot, dashboard lợi nhuận | `inventory`, `commerce`, `finance`, `system` | Cột `cost_price` ở `inventory_items`, `total_cost` ở `order_items`; mở rộng `SystemQueryService` (SQL `SUM` numeric) |
| US2 | Điều chỉnh số dư | `finance` | `FinanceService.adjustBalance`, controller admin; `purpose = 'ADMIN_ADJUSTMENT'`; thêm cột tham chiếu ở ledger |
| US3 | Nhật ký hoạt động khách | `identity` | Entity `UserActivityLog`, `ActivityLogService`, `GET /admin/activity-logs`; các module khác ghi qua service này (đã phụ thuộc `identity`) |
| US4 | Cài đặt hệ thống, nội dung công khai, bảo trì, cooldown | `system` (+ `commerce` cho cooldown/VAT) | `SettingsService` trên `SystemSetting`, `MaintenanceGuard`, controller admin và công khai |
| US5 | Thành viên nâng cao | `identity` | Mở rộng `AccountService.findAll`, `revoke-sessions`, bảo vệ admin cuối |
| US6 | Nạp thủ công, bật/tắt phương thức | `finance` | Entity `ManualDepositRequest`, cấu hình phương thức lưu trong `SystemSetting` |
| US7 | Chặn IP, brute force | `identity` | Entity `BlockedIp`, cột khoá tạm ở `accounts`, `IpBlockGuard` (APP_GUARD), `LoginThrottleService` |
| US8 | Khuyến mãi nạp | `finance` | Entity `DepositPromotionTier`, helper thuần `computeDepositBonus`, dòng ledger `DEPOSIT_BONUS` |
| US9 | Kho hàng loạt, giới hạn mua, ưu tiên bán, xuất | `inventory`, `catalog`, `commerce` | Bulk delete/move/export; cột `min_purchase_qty`, `max_purchase_qty`, `sell_order` ở `products` |
| US10 | Top bán chạy, trạng thái job | `system` | `JobRegistryService` + entity `JobStatus`; DepositService và worker báo trạng thái |
| US11 | Blog | `blog` (mới) | `BlogPost`, `BlogCategory`; làm sạch HTML |
| US12 | Affiliate | `affiliate` (mới) | `AffiliateLink`, `AffiliateClick`, `AffiliateCommission`, `AffiliateWithdrawal`; không import `cashback` hay `sellers` |
| US13 | Email campaign | `email-campaign` (mới) | `EmailCampaign`, `EmailQueueItem`, worker, `MailerService` |
| US14 | Tiền tệ, ngôn ngữ, giao diện | `system` | `Currency`, `Language`; nhóm cài đặt `branding` |

### Thực thể và migration mới

| Migration (đặt tên mẫu `17930000000NN-...`) | Nội dung | Story |
| :-- | :-- | :-- |
| `AddInventoryCostPriceAndOrderItemTotalCost` | `inventory_items.cost_price numeric(19,4) NULL` + check `>= 0`; `order_items.total_cost numeric(19,4) NOT NULL DEFAULT 0` + check `>= 0`, `cost_missing boolean DEFAULT false`; chỉ mục `orders(placed_at)` nếu thiếu | US1 |
| `AddWalletLedgerReferenceColumns` | `wallet_transactions`: `reason varchar(500) NULL`, `created_by_account_id uuid NULL`, `ref_type varchar(50) NULL`, `ref_id uuid NULL`; chỉ mục `(ref_type, ref_id)`; unique một phần `(ref_type, ref_id, purpose)` cho `DEPOSIT_BONUS` | US2, US6, US8, US12 |
| `AddUserActivityLogs` | `user_activity_logs` (`account_id` null được cho đăng nhập sai, `action`, `ip_address`, `user_agent`, `ref_type`, `ref_id`, `created_at`), chỉ mục `(account_id, created_at)`, `(ip_address, action, created_at)` | US3 |
| `AddSecuritySettingsAndBlockedIps` | `blocked_ips` (`ip` unique, `reason`, `attempts`, `blocked_until` null = vĩnh viễn, `source`); `accounts.failed_login_count`, `accounts.locked_until` | US7 |
| `AddManualDepositRequests` | `manual_deposit_requests` (`status`, `reviewed_by`, `review_reason`, `ledger_id`, `idempotency_key`); chỉ mục `(account_id, status)` | US6 |
| `AddDepositPromotionTiers` | `deposit_promotion_tiers` (`min_amount` unique, `bonus_percent`, `active`) + check | US8 |
| `AddProductPurchaseRules` | `products.min_purchase_qty int DEFAULT 1`, `max_purchase_qty int NULL`, `sell_order enum DEFAULT 'OLDEST_FIRST'`; check `max >= min` | US9 |
| `AddJobStatuses` | `job_statuses` (`name` unique, `last_run_at`, `last_status`, `last_error`, `interval_seconds`) | US10 |
| `AddBlog` | `blog_categories`, `blog_posts` (`slug` unique, `view_count`) | US11 |
| `AddAffiliate` | 4 bảng affiliate + `accounts.referred_by_affiliate_link_id` (null) | US12 |
| `AddEmailCampaigns` | `email_campaigns`, `email_queue_items`, `accounts.email_marketing_opt_out boolean DEFAULT false` | US13 |
| `AddCurrenciesAndLanguages` | `currencies`, `languages` (partial unique cho `is_default`) | US14 |

Cài đặt (US4 và nhóm `security`, `affiliate`, `branding`, phương thức nạp) không cần migration: lưu ở
`system_settings` theo khoá `settings.<group>`; secret lưu dạng `encryptedValue` do `CryptoService`.
`ActivityLog` dùng chung cho cả US3 và US7 (đếm lần đăng nhập sai theo IP trong 15 phút).

## Rủi ro và cách giảm

| # | Rủi ro | Cách xử lý trong plan |
| :-- | :-- | :-- |
| R1 | `wallet_transactions.idempotency_key` unique **toàn cục**: key do admin gửi có thể trùng key của luồng khác hoặc của admin khác | Không dùng thẳng header làm khoá ledger. Dùng `IdempotencyService.begin(scope='admin-balance-adjustment:<adminId>', key, requestHash)` rồi suy ra khoá ledger `admin-adj:<record.id>`. Cùng key khác payload trả `IDEMPOTENCY_CONFLICT` (409) |
| R2 | `FinanceService.reconcile` đòi mỗi lần nạp thành công có đúng một dòng ledger; dòng `DEPOSIT_BONUS`, `ADMIN_ADJUSTMENT`, `MANUAL_DEPOSIT` không gắn `payment_transaction_id` và unique một phần cấm tái dùng cột đó | Tham chiếu bằng `ref_type/ref_id` mới; cập nhật `reconcile` để biết các `purpose` này; thêm test reconcile sau chuỗi nạp + thưởng + điều chỉnh (SC-002) |
| R3 | Mã lỗi thiếu tiền hiện là `INSUFFICIENT_BALANCE` (HTTP 400), spec và quy ước API dùng `INSUFFICIENT_FUNDS` (422) | Endpoint mới của admin trả `INSUFFICIENT_FUNDS` 422 như spec; không đổi hành vi checkout cũ. Cần chốt có thống nhất lại không (xem Phụ thuộc quyết định) |
| R4 | Ghi tiền đồng thời (hai admin trừ cùng ví, hai admin duyệt cùng yêu cầu nạp, callback SePay trùng duyệt thủ công) | Khoá ví `pessimistic_write` trong `moveBalance`; yêu cầu nạp thủ công khoá dòng và đổi trạng thái có điều kiện `WHERE status='PENDING'`; test song song bằng `Promise.all` trên DB thật |
| R5 | Secret (SMTP, Telegram) rò qua response, audit, log | `SettingsService` tách `secretFields` theo nhóm, mã hoá khi lưu, response chỉ `...Configured`; mở rộng `redactSecrets` và test snapshot audit |
| R6 | Xuất kho có payload thật là thao tác nhạy cảm nhất | Mặc định che; `includePayload=true` ghi audit trước khi trả dữ liệu (ai, số lượng, bộ lọc, không nội dung), giới hạn dòng, xuất theo luồng, không log body. Có thêm xác nhận mật khẩu hoặc giới hạn tần suất hay không: chờ quyết định #10 |
| R7 | Công thức CSV (ô bắt đầu `=`, `+`, `-`, `@`) trong xuất sản phẩm/kho | Thêm tiền tố `'` khi ghi CSV; test riêng |
| R8 | Guard chặn IP và bảo trì chạy mỗi request | Cache trong bộ nhớ vài giây, vô hiệu hoá cache khi admin ghi; chấp nhận độ trễ ngắn giữa nhiều instance. Webhook SePay và `/auth/login` miễn bảo trì (FR-016); admin tự khoá IP của mình vẫn bị chặn (US7.6) |
| R9 | Tự chặn đăng nhập hàng loạt (khoá tài khoản bằng cách cố ý đăng nhập sai) | Khoá tài khoản tạm thời có hạn; trả cùng thông báo `INVALID_CREDENTIALS` để không lộ tài khoản tồn tại (FR-037); đếm theo IP tách khỏi đếm theo tài khoản |
| R10 | Ghi nhật ký hoạt động làm chậm hoặc làm hỏng luồng chính | Ghi sau commit, bắt lỗi và log cảnh báo, không ném lỗi ra ngoài; index theo `(account_id, created_at)` |
| R11 | Phiên bản múi giờ và đầu tuần lệch số liệu dashboard | Hàm thuần `resolveDashboardPeriods(now, tz)` có unit test; mặc định `Asia/Ho_Chi_Minh`, thứ Hai (chờ quyết định #3) |
| R12 | Lợi nhuận sai khi đơn hoàn tiền, hoàn một phần, có voucher | Doanh thu tính từ `orders.total_amount - refunded_amount`, giá vốn lấy từ `order_items.total_cost`; cách xử lý giá vốn khi hoàn chờ quyết định #2; dữ liệu cũ thiếu giá vốn gắn `costMissing` |
| R13 | `autoRefundOnIntegrationError` chưa có nơi móc (chưa có worker dispatch tích hợp) | Triển khai móc ở `BuffTuongTacModule` khi gửi đơn provider lỗi; trước đó chỉ lưu cấu hình và test đơn vị cho hàm quyết định. Ghi rõ trong tài liệu, không khẳng định đã hoàn tiền tự động |
| R14 | Email campaign cần worker và thư viện mail chưa có; outbox chưa có consumer | Xin duyệt thư viện; worker riêng của `email-campaign` đọc `email_queue_items` với `FOR UPDATE SKIP LOCKED`, không dùng outbox chung |
| R15 | Affiliate đụng tiền nhưng không được chung bảng/mã với `cashback` và `sellers` | Module riêng, test tĩnh `grep` chặn import chéo (FR-051), ledger hoa hồng tách khỏi `wallet_transactions` |
| R16 | Route trùng tham số: `GET .../products/export` và `.../inventory-items/export` bị bắt bởi `:id` | Khai báo handler `export` trước `:id`; thêm test định tuyến |
| R17 | Làm sạch HTML sai gây XSS ở nội dung chính sách, blog | Dùng thư viện đã duyệt, danh sách thẻ cho phép, test với payload `<script>`, `onerror` |

## Phụ thuộc quyết định

Các mục dưới đây lấy nguyên từ mục Clarifications của [spec.md](spec.md). Plan **không tự chốt**; mỗi
mục ghi task bị chặn để người quyết định biết ảnh hưởng.

| # | Câu hỏi | FR/US liên quan | Task bị chặn hoặc cần làm lại sau khi chốt |
| :-- | :-- | :-- | :-- |
| 1 | ~~Nơi lưu giá vốn~~: đã chốt 14/12/2026, theo từng inventory item | FR-004, FR-005, US1 | Không còn chặn T019, T020, T022 |
| 2 | Đơn hoàn tiền (kể cả hoàn một phần) có tính vào doanh thu/lợi nhuận không | FR-006, FR-007, US1 | T024 |
| 3 | Múi giờ và đầu tuần của mốc dashboard | FR-007 | T016, T023, T024 |
| 4 | VAT cộng thêm hay đã gồm trong giá; có xuất hoá đơn không | FR-018, US4 | T063 |
| 5 | Affiliate: nền tính hoa hồng (tiền nạp gốc hay gồm thưởng), xử lý khi hoàn nạp, chống tự giới thiệu, rút ra ngoài hay vào ví | FR-053, FR-055, US12 | T163, T165, T166 |
| 6 | Khuyến mãi nạp có áp cho nạp thủ công không; mốc cao nhất hay cộng dồn | FR-040, US8 | T111, T118 |
| 7 | BE có 2FA không; nếu chưa thì bỏ FR-024 | FR-024, US5 | T075 (đối chiếu mã: chưa thấy 2FA trong `src/modules/identity`) |
| 8 | Check live tài khoản bên thứ ba | Out of Scope chưa quyết | Chưa có task |
| 9 | Thời hạn giữ nhật ký hoạt động và cách dọn | FR-014, US3 | T048 |
| 10 | Xuất kho có payload: xác nhận lại mật khẩu hoặc giới hạn tần suất | FR-043, US9 | T132 |
| 11 | Danh sách IP cho phép của admin | US7 kịch bản 6 | T108 |
| 12 | Hạ tầng proxy để lấy IP thật | US3, US7 | T006 (cần giá trị `TRUST_PROXY` thật) |
| 13 | Giới hạn nạp thủ công `PENDING` và mức min/max mặc định | FR-026, FR-032 | T086, T093 |

Các điểm bổ sung do plan phát hiện khi đối chiếu mã, cần chủ dự án xem (không có trong spec):

| # | Câu hỏi | Liên quan |
| :-- | :-- | :-- |
| A | Mã lỗi thiếu tiền thống nhất `INSUFFICIENT_FUNDS` (spec, quy ước) hay giữ `INSUFFICIENT_BALANCE` (mã hiện tại) | US2, FR-010 |
| B | Dashboard giữ khoá `last24Hours`/`last30Days` hiện có và thêm khối `periods` mới, hay thay hẳn | US1, FR-006 |
| C | Lỗi khi đăng nhập đúng mật khẩu lúc tài khoản đang bị khoá: trả `INVALID_CREDENTIALS` giống sai mật khẩu (không lộ tài khoản) hay mã riêng | US7, FR-036, FR-037 |
| D | BE chưa có OTP và quên mật khẩu: bỏ phần OTP/quên mật khẩu của FR-035 hay chờ tính năng đó | US7, FR-035 |
| E | `lastActiveAt` lấy từ đâu: `lastLoginAt`, phiên gần nhất hay dòng nhật ký gần nhất | US5, FR-022 |
| F | Danh sách nhóm cài đặt ở FR-015 chưa gồm `security`, `affiliate`, `branding`, phương thức nạp | US4, US7, US12, US14 |
| G | Cần thư viện mail, làm sạch HTML, tuỳ chọn lập lịch: được thêm dependency không | US4, US11, US13 |
| H | Khách tắt nhận email cần endpoint khách để bật/tắt (spec chưa nêu) | US13, FR-058 |

## Project Structure

### Documentation (this feature)

```text
specs/005-admin-panel/
├── plan.md                    # File này
├── spec.md                    # 14 user story, 61 FR, 10 SC
├── tasks.md                   # Task theo phase và user story
└── contracts/
    └── api-admin-panel.md     # Chỉ mục hợp đồng API mới và thay đổi
```

Khi triển khai từng endpoint, file hợp đồng 10 mục theo Hiến pháp mục VI đặt trong
`specs/005-admin-panel/contracts/<module>/` (ví dụ `contracts/finance/POST_admin_accounts_id_balance-adjustments.md`),
theo mẫu của [specs/003-platform/contracts/system](../003-platform/contracts/system/GET_admin_dashboard_overview.md).

### Source Code (repository root)

```text
src/
├── common/
│   ├── utils/                       # redact.ts (mở rộng), csv.ts (mới, thuần), money.ts (dùng lại)
│   └── guards/                      # chỉ dùng JwtAuthGuard, RolesGuard hiện có
├── database/migrations/             # 12 migration mới (bảng ở trên)
└── modules/
    ├── identity/                    # US3, US5, US7: UserActivityLog, BlockedIp, IpBlockGuard, LoginThrottleService, revoke-sessions
    ├── finance/                     # US2, US6, US8: adjustBalance, ManualDepositRequest, DepositPromotionTier, bonus
    ├── commerce/                    # US1, US4, US9: totalCost snapshot, cooldown, min/max qty
    ├── catalog/                     # US9: product purchase rules, products export
    ├── inventory/                   # US9: bulk delete/move/export, sellOrder
    ├── system/                      # US1, US4, US10, US14: SettingsService, MaintenanceGuard, JobRegistry, Currency, Language, top-products
    ├── blog/                        # US11 (mới)
    ├── affiliate/                   # US12 (mới)
    └── email-campaign/              # US13 (mới)
tests/
├── admin-panel/                     # e2e theo story: dashboard, balance-adjustment, activity, settings, ...
├── security/rbac-admin-panel.spec.ts
└── security/redaction-admin-panel.spec.ts
```

**Structure Decision**: Ba module mới đều nằm dưới `src/modules/`, đăng ký trong `AppModule`, chỉ phụ
thuộc `identity` và `system` (và `finance` cho `affiliate`). Guard chặn IP đặt ở `identity` vì
`system` đã import `identity`; guard bảo trì đặt ở `system`. Cần cập nhật
[structure-be.md](../000-foundation/contracts/structure-be.md) cho bảng Entity Ownership sau khi giao P3
(việc này thuộc mảng foundation, không làm trong mảng 005).

## Giao theo đợt

| Đợt | Story | Điều kiện hoàn thành |
| :-- | :-- | :-- |
| P1 | US1 đến US5 | Dashboard có lợi nhuận, điều chỉnh số dư idempotent, nhật ký hoạt động, API cài đặt + bảo trì + cooldown, danh sách thành viên mới; test truy cập 401/403, reconcile sạch, migration up/down/up |
| P2 | US6 đến US10 | Nạp thủ công và bật/tắt, chặn IP + khoá tài khoản, khuyến mãi nạp, bulk kho + giới hạn mua + sellOrder, top bán chạy + jobs; test concurrency và idempotency |
| P3 | US11 đến US14 | Blog, affiliate, email campaign, tiền tệ/ngôn ngữ/branding; chỉ bắt đầu affiliate sau khi nạp thủ công và ledger ổn định |

Thứ tự phụ thuộc: Phase 2 (nền) chặn mọi story. US3 trước US7. US4 (cài đặt, SMTP) trước US13. US2
và ledger tham chiếu trước US6, US8, US12. US1 phải xong sớm vì snapshot giá vốn chỉ đúng với đơn tạo
sau khi migration chạy.

## Complexity Tracking

| Điểm | Lý do | Phương án đơn giản hơn bị loại |
| :-- | :-- | :-- |
| 3 module mới (`blog`, `affiliate`, `email-campaign`) | Ranh giới nghiệp vụ độc lập, không dùng chung bảng với `cashback`/`sellers` (FR-051) | Nhét vào `system`: làm `system` phình và dễ import chéo với `cashback` |
| Ledger tham chiếu `ref_type/ref_id` | Cần gắn dòng thưởng, điều chỉnh, nạp thủ công vào nguồn mà không tái dùng `payment_transaction_id` (unique) | Tái dùng `description`: không truy vết và không ràng buộc được |

Không có vi phạm hiến pháp.

## Cập nhật Chặng 1 (15/12/2026 — QĐ 1, 2, 5 & sửa nền Jest/Lint)

- **Gỡ bỏ hoàn toàn (`BIZ-UI-06`, QĐ 1)**: Xóa `seasons`, `packages`, `ProductTestCampaign`, `coupon_seasons`, `coupon_packages` và mọi cột/tham chiếu `seasonId`/`packageId`/`applicableSeasonIds`/`applicablePackageIds` ở BE (`pricing`, `purchase`, `analytics`, `coupons`, `buff-tuong-tac`, `seeds`, `swagger-tags`, `app.module`), FE (`AdminSeasonsPage`, `AdminPackagesPage`, `AdminTestCampaignsPage`, routes, menu, APIs, modals) và DB qua migration mới `1796800000000-RemoveSeasonsPackagesAndTestCampaigns.ts` (kèm upsert 2 danh mục cố định trong `categories`).
- **Quy ước UI & Sửa nền (QĐ 5, `BIZ-UI-04`, `BIZ-UI-05`, `BIZ-UI-07`)**: Tạo component dùng lại `ShortId` (`5 ký tự đầu + .... + 4 ký tự cuối` + nút copy), ẩn chữ "SePay" khỏi toàn bộ giao diện khách, tách rẽ nhánh `loading -> error -> empty -> data` trên mọi trang admin (sửa lỗi ở `/admin/orders`), tự sinh mã voucher + placeholder Tên.
- **Sửa nền BE**: Sửa cấu hình Jest cho `@nestjs/bull` (`npm test` pass 100%) và dọn lỗi eslint trong `src/` (`npm run lint` pass 0 errors).

## Cập nhật Chặng 3 (15/12/2026 — QĐ 3, `FR-004`, `BIZ-UI-03`)

- Triển khai `InventoryItem.costPrice`, `InventoryImportPreset`, và luồng Import hàng loạt kho TikTok (`.txt`/`.xlsx`) tại `specs/002-shopping-commerce-finance/` (Phase 14: `T126–T133`).
- Quyết định thư viện FE: dùng `read-excel-file` (nhẹ, zero heavy runtime overhead, đủ đọc tên sheet và dữ liệu hàng/cột `.xlsx` phía client).
