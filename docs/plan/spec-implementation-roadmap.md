# Kiểm kê Spec Kit và kế hoạch triển khai theo session

**Mốc kiểm kê** 09/12/2026. Backend ở `feature/direct-payment`, HEAD `2187a93`, gồm cả các file đang sửa và file chưa commit. Frontend ở HEAD `9579472`. Đọc lại `git status --short` và `git rev-parse --short HEAD` ở cả hai repo khi bắt đầu session mới.

Phạm vi gồm tám nhóm `000` đến `007`, cả đặc tả Direct Payment bổ sung của `002`. Trạng thái dựa trên luồng gọi được trong source, kiểm tra contract và kết quả test ghi ở cuối. Các báo cáo triển khai cũ và ô checkbox trong task dùng để tra cứu. Chỉ đánh dấu **Nghiệm thu** sau khi đủ hành vi bắt buộc của spec và flow cần thiết đã chạy qua API hoặc UI trên môi trường test.

## 1. Danh sách use case và phần còn thiếu

| Spec | Kết luận |
| --- | --- |
| [000 · Foundation](../../specs/000-foundation/spec.md) | Có nền. Còn lệch hợp đồng, bảo mật dữ liệu và bằng chứng migration/tích hợp. |
| [001 · Identity, Catalog](../../specs/001-identity-catalog/spec.md) | Có backend cho sáu nhóm US. Còn kiểm chứng contract, token family, cạnh tranh quyền admin và UI tương ứng. |
| [002 · Shopping, Commerce, Finance](../../specs/002-shopping-commerce-finance/spec.md) | Có luồng backend chính. Còn nối giỏ/checkout UI, đối soát admin, hoàn thiện Direct Payment và các ca tiền/kho đồng thời. |
| [003 · Platform](../../specs/003-platform/spec.md) | Có phần lớn API. Thiếu consumer phát sự kiện tool từ outbox và giao diện cho các luồng hỗ trợ. |
| [004 · Single-owner shop](../../specs/004-single-owner-shop/spec.md) | Mô hình role và nhiều luồng đã có. Còn mua đúng món TikTok, chính sách Buff và chuyển dữ liệu seller lịch sử. |
| [005 · Admin Panel](../../specs/005-admin-panel/spec.md) | Có một phần P1 trong working tree, còn nhiều use case P1–P3. |
| [006 · Tăng Tương Tác Việt](../../specs/006-external-integrations/tangtuongtacviet-api-spec.md) | Có client, worker và polling. Còn nghiệm thu giao tiếp nhà cung cấp và đường đối soát lỗi. |
| [007 · Partner API](../../specs/007-user-partner-api/spec.md) | Đã có đặc tả, hợp đồng và kế hoạch. Chưa thấy implementation theo các contract. |

Tại mốc kiểm kê, chưa có nhóm nào đủ bằng chứng để đóng toàn bộ. Các luồng đã có backend dưới đây nên được nghiệm thu hoặc hoàn thiện theo gap cụ thể, tránh làm lại.

### 000 và 001 · Nền tảng, tài khoản và catalog

| Use case | Đã thấy và phần cần làm | Session |
| --- | --- | --- |
| 000 US1 · Hai role, API seller ngừng | Có controller trả `410`, DTO/guard và kiểm tra admin cuối. Chạy qua HTTP và PostgreSQL với hai admin thay đổi đồng thời. [SellersController](../../src/modules/sellers/controllers/sellers.controller.ts) · [AccountService](../../src/modules/identity/services/account.service.ts) | 1 |
| 000 US2 · Transaction tiền/hàng | Checkout ví và refund có transaction, kho và ví có khóa. Đo race mua cùng món, cùng ví, cùng idempotency key; chốt bất biến cho direct, warranty và provider. [CommerceService](../../src/modules/commerce/services/commerce.service.ts) · [InventoryService](../../src/modules/inventory/services/inventory.service.ts) · [FinanceService](../../src/modules/finance/services/finance.service.ts) | 1, 2, 3, 4 |
| 000 US3 · Envelope, hợp đồng, idempotency | Có lớp chung và contract. `IdempotencyService.begin` đang đọc rồi insert, bắt lỗi rồi đọc lại trong cùng transaction. Kiểm tra race trên PostgreSQL, chốt scope/fingerprint và đồng bộ route, mã lỗi, phân trang theo từng flow. [IdempotencyService](../../src/modules/system/services/idempotency.service.ts) · [API conventions](../../docs/api/conventions.md) | 1 và mỗi session |
| 000 US4 · Migration/schema | Config tắt synchronize. Một số migration đã sửa ở working tree. Xác định migration nào đã chạy ở môi trường đích trước khi chỉnh, thử chuỗi up/down/up và giữ dữ liệu cũ. [Data source](../../src/database/data-source.ts) · [Schema rules](../rule/schema.md) | 1 và mỗi session có schema |
| 000 US5 · Redaction và ownership | Có mã hóa kho và kiểm tra owner. Checkout ví hiện đưa response có thể gồm payload vào idempotency record. Rà replay lưu metadata an toàn, logger, audit, quyền xem order, ticket và claim. [CommerceService.checkout và serializeOrder](../../src/modules/commerce/services/commerce.service.ts) · [Redaction](../../src/common/utils/redact.ts) | 1, 2, 3, 4, 6 |
| 000 US6–7 · Module và quy ước FE | Có module NestJS và layout/router FE. Đối chiếu dependency khi làm từng slice. Kiểm tra trạng thái loading, empty, error và backend là nguồn chuẩn cho giỏ, ví, đơn. [AppModule](../../src/app.module.ts) · [Router FE](../../../MMO_Shopping_FE/src/routes/index.tsx) | Mỗi session |
| 001 US1–2 · Đăng ký, login, refresh, logout, profile | Các route và logic session đã có. Kiểm register tạo account/ví/giỏ, role input lạ, trùng email, refresh rotate/reuse, revoke mọi phiên còn hoạt động và owner đọc profile. Đối chiếu auth client FE. [AuthService](../../src/modules/identity/services/auth.service.ts) · [Auth flow test](../../tests/auth/auth-flow.spec.ts) | 1 |
| 001 US3 · CRUD account và role | Có CRUD/list role/revoke sessions. Kiểm search, pagination, session sau khóa/xóa/đổi role, hai admin đồng thời và màn admin account. [AdminAccountController](../../src/modules/identity/controllers/admin-account.controller.ts) · [AdminAccountsPage](../../../MMO_Shopping_FE/src/pages/admin/AdminAccountsPage.tsx) | 1, 5 |
| 001 US4–6 · Public catalog và admin category/product/variant | Controller và màn admin catalog đã có. Đối chiếu public list/detail, active/inactive, giá, tồn, FK khi soft delete, audit và shape UI. Scope review từng món lấy theo 004, ghi lại khi contract 001 còn mô tả V1 chưa có review. [CatalogService](../../src/modules/catalog/services/catalog.service.ts) · [Catalog admin test](../../tests/catalog/catalog-admin.spec.ts) | 2 |

### 002 và 004 · Mua hàng, kho và mô hình một chủ

| Use case | Đã thấy và phần cần làm | Session |
| --- | --- | --- |
| 002 US1 · Cart, favorite, view | Có controller và truy vấn backend. Cart FE hiện là giao diện tĩnh, cần nối danh sách/thêm/sửa/xóa, checkout và các thao tác favorite/view theo contract. [ShoppingController](../../src/modules/shopping/controllers/shopping.controller.ts) · [CartPage](../../../MMO_Shopping_FE/src/pages/CartPage.tsx) | 2 |
| 002 US2, US5 · Wallet checkout và voucher | Có checkout ví, validate và CRUD voucher. Chạy giới hạn global/per-account, giá snapshot, replay và rollback thiếu tiền/hết hàng. Cần đấu nối thao tác khách. [CommerceService](../../src/modules/commerce/services/commerce.service.ts) · [Voucher test](../../tests/business-rules/voucher.spec.ts) | 2 |
| 002 US3–4 · Chi tiết đơn, admin status, refund | Đã có đọc đơn theo owner và refund ledger. `updateOrderStatus` đang gán trạng thái yêu cầu, cần bảo vệ transition theo hợp đồng. Rà chi tiết admin gắn ledger/fulfillment và màn khách nhận hàng. [CommerceService](../../src/modules/commerce/services/commerce.service.ts) · [Refund test](../../tests/commerce/refund.spec.ts) | 2, 3 |
| 002 US6–7 · Ví, SePay nạp ví và callback chung | Có số dư/ledger, QR, webhook, reconcile và admin resolve. Nghiệm thu SePay nạp lệch/trễ, callback replay, ký sai, admin tranh duyệt, ledger bất biến. [FinanceController](../../src/modules/finance/controllers/finance.controller.ts) · [DepositService](../../src/modules/finance/services/deposit.service.ts) | 2 |
| 002 US8 · Kho hàng số | Có CRUD một món, mã hóa, preview/metadata. Chạy transition, RBAC, payload redaction, reserve/sell và race. Thao tác kho hàng loạt theo 005 US9. [InventoryService](../../src/modules/inventory/services/inventory.service.ts) · [AdminInventoryPage](../../../MMO_Shopping_FE/src/pages/admin/AdminInventoryPage.tsx) | 2, 7 |
| 002 mở rộng · Direct Payment | Có OTP, API checkout/polling, webhook, timeout và worker. Guard JWT cấp controller vẫn áp vào checkout/status của guest dù hai method thêm guard tùy chọn. Sau khi sửa đường HTTP, cần sửa bước lấy giỏ/tạo đơn hiện dùng email thay account ID. Handler ghi job trong transaction, còn worker gửi email ở mức log nhưng vẫn set `deliveredAt`. Cần chốt owner/guest, tài khoản nhận credit và trạng thái chuẩn, đồng bộ inventory link, dispatch sau commit và làm UI QR/polling/bàn giao. [Direct Payment spec](../../specs/002-shopping-commerce-finance/DIRECT_PAYMENT_FEATURE.md) · [CommerceController](../../src/modules/commerce/controllers/commerce.controller.ts) · [DirectPaymentHandler](../../src/modules/finance/services/direct-payment-handler.service.ts) · [OrderDeliveryWorker](../../src/modules/commerce/workers/order-delivery.worker.ts) | 3 |
| 004 US1, US6 · Mô hình role, guard, admin cuối | Có code ngừng seller và khóa/gỡ quyền admin cuối trong `AccountService`, analytics controller đã có guard ADMIN. Còn chạy HTTP/DB test và xử lý cạnh tranh khóa nếu xuất hiện. [Account tests](../../src/modules/identity/services/account.service.spec.ts) · [AnalyticsController](../../src/modules/analytics/controllers/analytics.controller.ts) | 1 |
| 004 US2 · Bán đúng tài khoản TikTok | Entity có preview/metadata và API review đã có. Catalog chưa list từng inventory item, giỏ và reserve hiện chọn theo variant. Cần API list/ảnh an toàn, chọn đúng ID xuyên UI → giỏ → checkout và review sau mua. [CatalogController](../../src/modules/catalog/controllers/catalog.controller.ts) · [ProductReviewController](../../src/modules/commerce/controllers/product-review.controller.ts) · [Hợp đồng list kho](../../specs/004-single-owner-shop/contracts/api/GET_products_id_inventory_items.md) | 2 |
| 004 US3 · Campaign Buff | Có quản lý campaign, gửi/yêu cầu, hủy, xử lý và gọi Tăng Tương Tác Việt. Còn đồng bộ tài liệu/FE theo target và loại dịch vụ, nghiệm thu tiến độ, chốt chính sách thu/hoàn trước khi ghi tiền cho campaign. [BuffService](../../src/modules/buff-tuong-tac/services/buff-tuong-tac.service.ts) · [JoinChungSucPage](../../../MMO_Shopping_FE/src/pages/chung-suc/JoinChungSucPage.tsx) | 4 |
| 004 US4–5 · Mã voucher, mã game, cashback và giá | Có module riêng cho cashback và pricing; checkout lấy giá từ variant. Nghiệm thu cả ba diện dữ liệu, loại trừ ưu đãi seller và kiểm SePay ở 002. [PriceEngine](../../src/modules/pricing/services/price-engine.service.ts) · [CashbackController](../../src/modules/cashback/controllers/cashback.controller.ts) | 1, 2, 4 |
| 004 US7 · Dữ liệu seller lịch sử | API đã ngừng. Còn kiểm kê FK, số lượng theo role, session, ánh xạ giữ nguyên account/ledger, phục hồi và đối soát. Quyết định archive/drop dựa trên báo cáo hiện trạng và điều kiện trong spec. [Kế hoạch single-owner](../../specs/004-single-owner-shop/plan.md) · [Bản ghi ngừng seller](../changes/seller-role-disabled-2026-10-23.md) | 1; migration vận hành riêng khi đủ bằng chứng |

### 003 và 006 · Tool, support và Buff provider

| Use case | Đã thấy và phần cần làm | Session |
| --- | --- | --- |
| 003 US1 · CRUD tool và rotate | Controller/service và test mock đã có. Nghiệm thu admin, audit/secret, deactivate giữ lịch sử và test kết nối gọi provider giả lập. [IntegrationService](../../src/modules/integration/services/integration.service.ts) · [Test hiện có](../../src/modules/integration/services/integration.service.spec.ts) | 4 |
| 003 US2–3 · Support code, pay, dispatch, callback | `AutomationService` tạo/trừ ví, ghi sự kiện, nhận callback và retry. Tìm thấy `OutboxService.enqueue` và producer nhưng chưa có consumer cho `SUPPORT_CODE_DISPATCH` và `SUPPORT_CODE_RETRY_DISPATCH`. Xác nhận còn là luồng sản phẩm độc lập hay cần hợp nhất với 004, sau đó triển khai consumer tương ứng và test fan-out/claim/retry/callback HMAC. [AutomationService](../../src/modules/automation/services/automation.service.ts) · [OutboxService](../../src/modules/system/services/outbox.service.ts) | 4 |
| 003 US4–5 · Ticket và bảo hành | Có API, polling tin nhắn và khóa món thay thế. Còn FE khách/admin, chạy user khác, hạn bảo hành, chuyển trạng thái và tranh một món thay thế. FE route Support hiện chuyển sang Chung Sức. [SupportService](../../src/modules/support/services/support.service.ts) · [Router FE](../../../MMO_Shopping_FE/src/routes/index.tsx) | 4 |
| 003 US6 · Báo cáo admin, dashboard, audit | Có route, truy vấn và các trang admin cơ bản. Nghiệm thu số liệu theo ngày/múi giờ, redaction/pagination và đối chiếu lọc với ledger. Lợi nhuận chi tiết là 005 US1. [SystemQueryService](../../src/modules/system/services/system-query.service.ts) · [AdminDashboardPage](../../../MMO_Shopping_FE/src/pages/admin/AdminDashboardPage.tsx) | 5 |
| 006 · Mapping gói, gửi đơn và polling | Client đọc service/balance, worker claim `CHECKING`, gửi `Default`/ `Custom Comments`, poll 30s, có đường gắn provider order ID. Cần nghiệm thu min/max, gói cũ, lỗi enqueue, timeout/accepted-but-no-ID, đối soát, một lần `add`, partial/cancel. [Provider client](../../src/modules/external-integrations/services/tang-tuong-tac-api.service.ts) · [BuffWorker](../../src/modules/buff-tuong-tac/processors/buff-worker.processor.ts) · [BuffStatusPoller](../../src/modules/buff-tuong-tac/services/buff-status-poller.service.ts) | 4 |

### 005 · Admin Panel

| Use case | Đã thấy và phần còn thiếu | Session |
| --- | --- | --- |
| US1 · Lợi nhuận | Dashboard có doanh thu; chưa thấy `costPrice` trên variant và snapshot `unitCost` trên order item. Cần chính sách hoàn một phần, số liệu 4 kỳ và dữ liệu thiếu giá vốn. [SystemQueryService](../../src/modules/system/services/system-query.service.ts) · [OrderItem](../../src/modules/commerce/entities/order-item.entity.ts) | 5 |
| US2 · Điều chỉnh ví | Đã có controller, service, ledger reference và test unit trong working tree. Cần UI, đối soát lỗi chuẩn, cạnh tranh trên DB và audit một lần. [AdminBalanceController](../../src/modules/finance/controllers/admin-balance.controller.ts) · [Adjust balance test](../../src/modules/finance/services/adjust-balance.spec.ts) | 5 |
| US3 · Nhật ký hoạt động | Có entity/migration, read API và các điểm ghi trong auth. Bổ sung/kiểm chứng nguồn phát sự kiện mua/nạp, mốc hoạt động, retention và UI. [ActivityLogService](../../src/modules/identity/services/activity-log.service.ts) · [AuthService](../../src/modules/identity/services/auth.service.ts) | 5 |
| US4 · Settings | Có service lưu nhóm cấu hình có secret. Chưa thấy controller settings/public-config và các hành vi maintenance, cooldown, HTML/FAQ, VAT và hoàn tự động theo policy. [SettingsService](../../src/modules/system/services/settings.service.ts) · [AdminSystemController](../../src/modules/system/controllers/admin-system.controller.ts) | 5 |
| US5 · Thành viên nâng cao | CRUD, revoke sessions và guard admin cuối đã có. Còn số dư, tổng nạp, last active, UI và audit theo contract. Reset 2FA đang hoãn theo spec. [AccountService](../../src/modules/identity/services/account.service.ts) | 1, 5 |
| US6 · Nạp thủ công | Admin xử lý giao dịch SePay đã có, quy trình USER tạo yêu cầu nạp thủ công và admin approve/reject còn thiếu, cùng toggle/limits/FE. [FinanceController](../../src/modules/finance/controllers/finance.controller.ts) | 7 |
| US7 · Block IP và chống brute force | Chưa thấy bảng/API/guard chặn IP và khóa theo ngưỡng đăng nhập. Chốt trusted proxy, cách admin tự khôi phục và chính sách audit. [005 US7](../../specs/005-admin-panel/spec.md#user-story-7---block-ip-và-chống-brute-force-priority-p2) | 7 |
| US8 · Khuyến mãi nạp | Có cột tham chiếu ledger trong working tree. Thiếu tier, policy mốc, ledger `DEPOSIT_BONUS` và UI. [WalletTransaction](../../src/modules/finance/entities/wallet-transaction.entity.ts) | 7 |
| US9 · Kho hàng loạt, giới hạn mua, ưu tiên bán | Có CRUD, CSV helper và reserve cũ nhất. Thiếu bulk delete/move, export kiểm quyền, min/max và chọn thứ tự. Phân biệt thứ tự chọn theo variant với đơn chọn đích danh ID. [InventoryService](../../src/modules/inventory/services/inventory.service.ts) · [CSV helper](../../src/common/utils/csv.ts) | 8 |
| US10 · Top sản phẩm và cron | Có báo cáo tổng. Thiếu endpoint xếp hạng và trạng thái từng job. [AdminSystemController](../../src/modules/system/controllers/admin-system.controller.ts) | 8 |
| US11 · Blog | Thiếu CRUD post/category, trang bài published và lượt xem. [005 spec FR-049–050](../../specs/005-admin-panel/spec.md) | 9 |
| US12 · Affiliate shop | Thiếu link/click, sổ hoa hồng riêng, idempotency theo nạp và quy trình rút/duyệt. Cần chốt nguồn tính, clawback, self-referral và ví đích. [005 spec FR-051–055](../../specs/005-admin-panel/spec.md) | 10 |
| US13 · Email campaign | Có worker notification dùng cho luồng khác. Thiếu campaign, giao hàng loạt SMTP, audience/opt-out, retry và tiến độ. [005 spec FR-056–058](../../specs/005-admin-panel/spec.md) | 9 |
| US14 · Hiển thị | Thiếu CRUD tiền tệ/ngôn ngữ, branding/public config và FE dùng cấu hình. Mọi phép hạch toán tiếp tục dùng VND. [005 spec FR-059–061](../../specs/005-admin-panel/spec.md) | 9 |

### 007 · API bán lại

| Use case | Thiếu | Session |
| --- | --- | --- |
| US1 · Key | Migration/key store, cấp/list/revoke, owner, scope, quota, rate limit, redaction và UI sao chép một lần. | 6A |
| US2 · Mua và giao | Kho API, checkout theo món và ví, attribution, external ref, replay scoped theo account, đọc đơn và payload riêng. | 6A |
| US3 · Dashboard USER | Đồng bộ retail sale theo revision, doanh số, hoàn hai phía và độ phủ dữ liệu. | 6B |
| US4 · Dashboard ADMIN | Bảng account/key, gross/refund/net từng đơn, nạp SePay xác nhận theo account, drill-down ledger. | 6B |

Nguồn chia việc và schema đề xuất. [007 tasks](../../specs/007-user-partner-api/tasks.md) · [007 data model](../../specs/007-user-partner-api/data-model.md) · [007 contracts](../../specs/007-user-partner-api/contracts/README.md)

## 2. Task theo thứ tự triển khai

Mỗi số là một session có điều kiện kết thúc. Các mục A/B/C có thể bàn giao riêng. Nếu cần quyết định nghiệp vụ, ghi rõ câu hỏi và tiếp tục phần độc lập có thể nghiệm thu.

| Session | Task cần làm | Điều kiện kết thúc |
| --- | --- | --- |
| 1 · Foundation và identity | Dựng PostgreSQL/Redis test riêng. Ghi baseline HEAD/diff, phiên bản migration và kết quả BE/FE. Nghiệm thu 001 auth/admin và 004 seller retirement. Kiểm hai admin đồng thời, session revocation, idempotency race và redaction. Kiểm kê seller legacy bằng truy vấn đọc, lên phương án mapping, rollback và đối soát. | Có fixture guest/USER A/USER B/ADMIN, DB test khởi tạo được, hồ sơ dữ liệu seller và kết quả hoặc gap cụ thể của mỗi kiểm tra foundation. |
| 2 · TikTok, giỏ và ví | A. Nghiệm thu catalog/admin. Hoàn thiện list theo tài khoản, preview/ảnh, đưa inventory ID từ ô chọn tới checkout và review. B. Nối FE cart, favorite/view, voucher, ví, đơn và nhận hàng. C. Hoàn tất status/refund, nạp và đối soát SePay. Cập nhật contract 001/002/004 cho luồng variant và luồng chọn món. | Mua và nhận đúng món bằng ví. Hai người mua đồng thời chỉ một đơn thành công. Refund và callback replay ghi tiền đúng một lần. |
| 3 · Direct Payment | Chốt guard của hai route guest, định danh guest, quyền lấy kết quả, nơi ghi credit và trạng thái chuẩn. Hoàn thiện OTP/QR → reserve → webhook, timeout cạnh tranh với callback, dispatch sau commit, adapter gửi email, polling và UI xác nhận. Đối chiếu mã thanh toán, xác thực webhook và giới hạn OTP/polling với các hợp đồng hiện có. | Guest và USER đi hết luồng QR. Tiền lệch/trễ được đối soát, timeout nhả kho, email test nhận đúng một lần và mốc bàn giao phản ánh gửi thành công. |
| 4 · Buff, tool và support | A. Chốt ranh giới campaign 004 với support code 003 và phép thu/hoàn. Đồng bộ contract/FE Buff, nghiệm thu provider 006 bằng fake server. Kiểm lại độc lập giữa mã Buff, voucher, seller và Hoàn Phí 247. B. Nếu giữ support code, thêm consumer outbox, dispatch và retry. C. Nối ticket/warranty cho khách và admin. | Có mapping trạng thái và flow A/B/C tương ứng. Timeout chưa rõ kết quả provider giữ CHECKING để admin đối soát. |
| 5 · Admin P1 | A. US1–3: chốt cost và hoàn một phần, snapshot giá vốn, báo cáo 4 kỳ, UI điều chỉnh ví và timeline mua/nạp. B. US4–5: settings/public-config, maintenance/cooldown/notice/secret, mở rộng dữ liệu account và revoke UI. Chốt VAT, auto-refund và retention. | Báo cáo khớp fixture order/ledger. Điều chỉnh chỉ ghi một debit/credit và audit. Settings bảo vệ secret và vẫn cho app xử lý auth/admin/webhook khi maintenance. |
| 6 · Partner API | A. 007 T001–T011 về key, mua và bàn giao dùng nền ví/kho. B. T012–T018 về đồng bộ bán lẻ, report và hai dashboard. T019 xuất bản theo gate của spec 007. | Thử từ cấp key đến mua/giao và đồng bộ số bán. Nạp 200.000, nhập 80.000, bán 100.000 → chênh lệch 20.000. Revoke giữ attribution lịch sử. |
| 7 · Nạp thủ công, bonus và bảo vệ login | 005 US6–8. Chốt ngưỡng, policy bonus, trusted proxy và cách admin khôi phục. Làm manual deposit/lời duyệt/ledger, toggle phương thức, bonus và chống brute force. | Hai admin duyệt một yêu cầu chỉ ghi tiền một lần. Bonus có dòng riêng. Login bị khóa/mở khóa đúng policy. |
| 8 · Kho hàng loạt và vận hành | 005 US9–10. Bulk void/move, export mặc định redact, giới hạn mua, thứ tự xuất, top sản phẩm và trạng thái cron. Chốt điều kiện trước khi mở xuất payload thật. | Bulk bỏ SOLD, export có quyền/audit, thứ tự và giới hạn xuất kho đúng, ranking và job status khớp fixture. |
| 9 · Blog, email campaign và hiển thị | 005 US11/13/14. Làm ba lát cắt nghiệp vụ: category/post published, campaign có SMTP và opt-out, currency/language/branding dựa trên settings. | Blog ẩn draft, mail sink nhận thư từ worker, public config an toàn, đổi tiền hiển thị vẫn hạch toán VND. |
| 10 · Affiliate và hồi quy cuối | 005 US12. Chốt nguồn tính commission, self-referral, hoàn nạp và đích trả tiền. Làm link/click/commission/rút/duyệt. Chạy mục 5 và cập nhật status từng spec/task theo kết quả. | Affiliate có sổ riêng, replay chỉ ghi một commission, phê duyệt không trả trùng. Có nghiệm thu cuối và danh sách mục còn hoãn hoặc chờ quyết định. |

Session 4 có thể chạy độc lập với 3 sau khi có môi trường test và nền tiền/quyền. Session 6 cần checkout theo inventory ID và đối soát ví từ 2. Báo cáo B2B dùng ledger. Nếu 5 đã thêm giá vốn thì B2B áp dụng cùng quy tắc snapshot khi mua. Session 7/9 dùng settings của 5. Session 10 cần nguồn nạp và bonus đã chốt ở 7.

## 3. Context cần bàn giao khi chuyển session

Mỗi lần mở session, đọc dòng use case ở mục 1, việc ở mục 2 và file ở mục 4. Khi bàn giao, ghi:

- **Tiến độ** gồm spec, US/FR, task ID, branch/HEAD ở cả hai repo, file đang sửa và lát cắt tiếp theo. Dẫn commit hoặc diff đang làm dở.
- **Hợp đồng và quyết định** gồm endpoint/schema/fixture thay đổi, migration nào đã chạy ở đâu, cách giữ tương thích và các câu hỏi nghiệp vụ đang mở.
- **Môi trường test** gồm URL test, vai trò fixture, migration/seed, fake provider, mail sink và mốc thời gian dữ liệu. Ghi tên biến môi trường, giữ giá trị secret trong môi trường test.
- **Bằng chứng** gồm lệnh, kết quả pass/fail/skip, lỗi tái hiện, test và file liên quan. Ghi rõ unit, DB integration hay E2E. Cập nhật task đã hoàn tất trong spec tương ứng.
- **Điểm bắt đầu lần tới** gồm use case đầu tiên chưa đạt, file có logic chính và assert cần chứng minh.

Mở session đầu với nội dung sau để khoanh đúng việc.

> Thực hiện Session 1 trong `MMO_Shopping_BE/docs/plan/spec-implementation-roadmap.md`. Đọc các file ở mục 4, ghi lại HEAD và diff hiện có của BE/FE, xác minh DB test riêng rồi chạy F1. Tách lỗi đã tái hiện khỏi gap chưa chạy. Bàn giao theo mục 3 cùng task còn lại của Session 1 hoặc đầu vào đã sẵn sàng cho Session 2.

| Sau session | Context đặc thù chuyển tiếp |
| --- | --- |
| 1 | Cách boot DB/Redis riêng, bộ role fixture, tình trạng migrations, kết quả race admin/idempotency và kế hoạch dữ liệu seller cũ. |
| 2 | Contract inventory ID, fixture kho/ví, giá và bảo hành snapshot, voucher/refund, cách đối soát ledger và lấy hàng. |
| 3 | Định danh guest/USER, state machine, deadline QR, cách giả lập SePay/mail và xử lý tiền trễ/lệch. |
| 4 | Ranh giới hai luồng Buff, mapping provider, fake server, xử lý CHECKING, chính sách retry và contract ticket/warranty. |
| 5 | Giá vốn và mốc báo cáo, quy tắc hoàn, settings schema, nguồn activity và account metrics. |
| 6 | Scope/quota key, owner, attribution, external ref, công thức report, dữ liệu retail sync và quickstart staging. |
| 7 | Policy nạp/bonus, ledger reference, trusted proxy và điều kiện khóa/mở khóa. |
| 8 | Cách lựa kho theo variant/ID, quyền export, danh sách cron, công thức top sản phẩm. |
| 9 | Public config, locale, mail queue/opt-out/SMTP và quyền publish. |
| 10 | Policy affiliate/payout, kết quả hồi quy, migration và các mục chưa đạt hoặc hoãn. |

## 4. File phải đọc trước khi viết code

Thứ tự đọc là hiến pháp → spec/plan/tasks của slice → contract → source → test. [Hiến pháp](../../.specify/memory/constitution.md) · [BIZ rules](../rule/business.md) · [API conventions](../api/conventions.md) · [Cấu trúc BE](../structure/BE.md) · [Cấu trúc FE](../structure/FE.md)

| Session | Đặc tả và file triển khai |
| --- | --- |
| 1 | [000 tasks](../../specs/000-foundation/tasks.md) · [001 tasks](../../specs/001-identity-catalog/tasks.md) · [004 plan](../../specs/004-single-owner-shop/plan.md) · [AuthService](../../src/modules/identity/services/auth.service.ts) · [AccountService](../../src/modules/identity/services/account.service.ts) · [IdempotencyService](../../src/modules/system/services/idempotency.service.ts) · [Playwright config](../../playwright.config.ts) |
| 2 | [002 tasks](../../specs/002-shopping-commerce-finance/tasks.md) · [004 TikTok](../../specs/004-single-owner-shop/spec.md) · [CommerceService](../../src/modules/commerce/services/commerce.service.ts) · [InventoryService](../../src/modules/inventory/services/inventory.service.ts) · [DepositService](../../src/modules/finance/services/deposit.service.ts) · [ProductDetailPage](../../../MMO_Shopping_FE/src/pages/ProductDetailPage.tsx) · [CartPage](../../../MMO_Shopping_FE/src/pages/CartPage.tsx) |
| 3 | [Direct Payment](../../specs/002-shopping-commerce-finance/DIRECT_PAYMENT_FEATURE.md) · [CommerceController](../../src/modules/commerce/controllers/commerce.controller.ts) · [OTP controller](../../src/modules/identity/controllers/email-verification.controller.ts) · [DirectPaymentHandler](../../src/modules/finance/services/direct-payment-handler.service.ts) · [PaymentTimeoutWorker](../../src/modules/commerce/workers/payment-timeout.worker.ts) · [Polling test](../../tests/e2e/payment-status-polling.spec.ts) |
| 4 | [003 tasks](../../specs/003-platform/tasks.md) · [004 Buff refactor](../../specs/004-single-owner-shop/REFACTOR_BUFF_TUONG_TAC.md) · [006 provider contract](../../specs/006-external-integrations/tangtuongtacviet-api-spec.md) · [BuffService](../../src/modules/buff-tuong-tac/services/buff-tuong-tac.service.ts) · [AutomationService](../../src/modules/automation/services/automation.service.ts) · [SupportService](../../src/modules/support/services/support.service.ts) · [Campaign test](../../tests/buff-tuong-tac/campaign.spec.ts) |
| 5 | [005 tasks](../../specs/005-admin-panel/tasks.md) · [005 API contracts](../../specs/005-admin-panel/contracts/api-admin-panel.md) · [SystemQueryService](../../src/modules/system/services/system-query.service.ts) · [SettingsService](../../src/modules/system/services/settings.service.ts) · [ActivityLogService](../../src/modules/identity/services/activity-log.service.ts) · [FinanceService](../../src/modules/finance/services/finance.service.ts) |
| 6 | [007 plan](../../specs/007-user-partner-api/plan.md) · [007 tasks](../../specs/007-user-partner-api/tasks.md) · [007 contracts](../../specs/007-user-partner-api/contracts/README.md) · [Quickstart](../../specs/007-user-partner-api/quickstart.md) · [CommerceService](../../src/modules/commerce/services/commerce.service.ts) · [Router FE](../../../MMO_Shopping_FE/src/routes/index.tsx) |
| 7 | [005 US6–8](../../specs/005-admin-panel/spec.md) · [FinanceController](../../src/modules/finance/controllers/finance.controller.ts) · [DepositService](../../src/modules/finance/services/deposit.service.ts) · [AuthService](../../src/modules/identity/services/auth.service.ts) · [Deposit integration test](../../src/modules/finance/services/deposit.integration.spec.ts) |
| 8 | [005 US9–10](../../specs/005-admin-panel/spec.md) · [InventoryService](../../src/modules/inventory/services/inventory.service.ts) · [SystemQueryService](../../src/modules/system/services/system-query.service.ts) · [AdminInventoryPage](../../../MMO_Shopping_FE/src/pages/admin/AdminInventoryPage.tsx) |
| 9 | [005 US11/13/14](../../specs/005-admin-panel/spec.md) · [SettingsService](../../src/modules/system/services/settings.service.ts) · [Notification worker test](../../src/modules/notification/workers/notification.worker.spec.ts) · [Router FE](../../../MMO_Shopping_FE/src/routes/index.tsx) |
| 10 | [005 US12 và Open Questions](../../specs/005-admin-panel/spec.md#clarifications--open-questions) · [DepositService](../../src/modules/finance/services/deposit.service.ts) · [Cashback service](../../src/modules/cashback/services/cashback.service.ts) · [BIZ rules](../rule/business.md) |

## 5. Luồng test nghiệm thu

1. **Contract và build**. Chạy link checker, build/lint BE và FE theo package scripts. So sánh route, auth, DTO, envelope và pagination với hợp đồng.
2. **Unit / service**. Chạy Jest mục tiêu của slice rồi toàn suite. Kiểm chuyển trạng thái, decimal, validation, idempotency và redaction.
3. **Tích hợp PostgreSQL và Redis**. Kiểm tra kết nối trỏ DB test riêng, rồi chạy migration up/down/up, seed, test transaction và cạnh tranh thật. Suite nạp tiền tích hợp reset schema public, chỉ chạy với DB test có thể hủy. Dùng fake SePay/provider và mail sink.
4. **HTTP và UI**. Boot BE/FE trỏ cùng fixture. Chạy Playwright API trong thư mục tests, sau đó thao tác trang thật cho các luồng đã nối. Chạy tuần tự khi dùng chung DB fixture. [Playwright config](../../playwright.config.ts) · [Config dùng server đã bật](../../playwright.verify.config.ts) · [DB helpers](../../tests/helpers/db.ts)

| Flow | Bắt đầu → kết thúc | Assert bắt buộc |
| --- | --- | --- |
| F1 · Auth · S1 | Guest đăng ký → login → refresh → /me → admin revoke → thử request cũ | Role và session đúng. Hai admin bị thay đổi đồng thời vẫn còn ít nhất một admin hoạt động. Seller trả 410. |
| F2 · TikTok và ví · S2 | Admin tạo catalog + kho → USER A chọn món → nạp ví → giỏ/voucher → checkout → lấy hàng → review → admin hoàn → ledger | Đúng ID, snapshot, một debit và một refund mỗi nghiệp vụ. User B không đọc payload. Thử thiếu ví, voucher hết lượt, giá đổi và hai người tranh một món. |
| F3 · QR · S3 | OTP guest hoặc phiên USER → QR → callback fake → polling → mail sink và trang hoàn tất | Kiểm amount/credit, SOLD, đúng trạng thái, callback sai xác thực và replay, tiền lệch/trễ, timeout, giao email một lần và webhook cạnh tranh với timeout. Thử OTP tối đa 5 lần nhập, 3 lần gửi/giờ, polling 20 lần/phút theo Direct Payment spec, kiểm quyền guest/USER và mã thanh toán không đoán được. |
| F4 · Buff/tool · S4 | Admin verify service → USER gửi → fake provider → poll → admin đối soát. Nếu giữ 003, chạy pay → outbox → dispatch → callback → retry | Default/Custom Comments/min/max, CHECKING khi chưa rõ đã đặt, tránh gửi add lần hai, partial/cancel đúng. Luồng 003 kiểm debit, dispatch thứ tự và callback xác thực/idempotency. Mã Buff không đổi voucher/seller/referral, USER vẫn xem referral Hoàn Phí theo account và voucher chỉ có audience SELLER không áp dụng được. |
| F5 · Ticket/warranty · S4 | User mua → tạo ticket/claim → admin phản hồi và duyệt → cấp replacement → user xem kết quả | Cô lập giữa user, tin đầu ghi cùng ticket, claim quá hạn bị từ chối, hai claim tranh replacement chỉ một thành công. |
| F6 · Admin P1 · S5 | Seed đơn có/chưa có cost và partial refund → dashboard 4 kỳ → điều chỉnh ví → activity/audit → bật maintenance | Snapshot đứng vững sau đổi cost. Điều chỉnh lặp không ghi tiền lần hai. Settings giữ secret và cho phép admin/login/webhook theo chính sách. |
| F7 · Partner · S6 | Nạp → tạo key → list → mua → retry qua key mới → giao → sync retail → USER/ADMIN report → revoke | Fixture 200.000/80.000/100.000 cho chênh lệch 20.000. Thiếu sync hiển thị thiếu dữ liệu. Ownership/scope, hoàn hai phía và revoke đúng. |
| F8 · Tiền nạp và security · S7 | USER yêu cầu nạp → ADMIN approve/reject → ledger/bonus. Login sai đến ngưỡng → hết hạn/gỡ khóa → login lại | Duyệt đồng thời chỉ một credit, bonus riêng, toggle áp cho yêu cầu mới, IP/account bị khóa và mở lại đúng policy. |
| F9 · Kho và jobs · S8 | Bulk mixed status → move/void → export → đặt theo giới hạn và thứ tự → top products/jobs | Bỏ trạng thái cấm, export mặc định che payload, audit khi có quyền, đúng ranking và job status. |
| F10 · Nội dung và affiliate · S9–10 | Publish bài/config → gửi campaign vào mail sink → USER dùng affiliate link và nạp → admin xử lý rút | Draft ẩn, opt-out được giữ, đổi tiền hiển thị vẫn VND, không tự giới thiệu, payout/commission không lặp. |

Khi đóng một spec, ghi flow đạt, lệnh và kết quả, migration chạy ở DB test, use case hoãn theo spec và quyết định còn mở. Vòng hồi quy cuối chạy F1 → F2/F3 → F4/F5 → F6/F7 → F8/F9/F10. Seed lại giữa các flow nếu cần giữ kết quả xác định.

## Baseline đã chạy trong đợt kiểm kê

- Backend TypeScript `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.build.json` chạy thành công.
- Frontend TypeScript `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` chạy thành công.
- Backend Jest `npm test -- --runInBand --testPathIgnorePatterns=integration.spec.ts` với `NODE_ENV=test` chạy **41 suite, 225 test**, tất cả pass.
- Playwright `test --list` liệt kê **185 test trong 15 file**. Đây là danh sách test tìm được để lập kế hoạch chạy.
- Lượt kiểm link `specs/` báo 4 link cũ trong 004/006, gồm hai URL mã hóa mà script hiện đọc nguyên chuỗi.
- PostgreSQL/Redis E2E, migration up/down/up, thử UI và kiểm provider staging là các mục nghiệm thu của session tương ứng.

Các quyết định kiểm kê và bằng chứng đi kèm nằm trong [nhật ký kiểm kê](spec-implementation-audit.tsv).
