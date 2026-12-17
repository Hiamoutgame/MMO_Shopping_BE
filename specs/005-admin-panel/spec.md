# Feature Specification: Trang quản trị toàn quyền cho chủ shop

**Feature Branch**: `005-admin-panel`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Xây admin panel đủ quyền điều khiển theo mẫu yetistore1st: dashboard lợi nhuận, điều chỉnh số dư, nhật ký hoạt động, cài đặt hệ thống, quản lý thành viên, nạp thủ công, chống brute force, khuyến mãi nạp, thao tác kho hàng loạt, báo cáo, blog, affiliate, email campaign, tiền tệ/giao diện. Role vẫn chỉ USER/ADMIN."

## Nguồn và quy ước

Đối soát đơn theo key và khoản nạp của đối tác được đặc tả trong [spec API bán lại 007](../007-user-partner-api/spec.md).

Nguồn: [Khảo sát trang mẫu](../../docs/research/admin-panel-yetistore1st-2026-12-05.md),
[Bối cảnh nghiệp vụ](../../docs/business/admin-panel.md),
[Hiến pháp](../../.specify/memory/constitution.md),
[Quy tắc nghiệp vụ](../000-foundation/contracts/rule-business.md),
[Quy ước API](../000-foundation/contracts/api-conventions.md),
[Entities](../000-foundation/contracts/entities.md),
[Spec 004](../004-single-owner-shop/spec.md).

Quy ước chung cho mọi story:

- Mọi API nằm dưới `/api/v1/admin/...` và qua guard `ADMIN`. Guest nhận `401 UNAUTHORIZED`, `USER` nhận `403 FORBIDDEN`.
- Envelope `{ success, data, message, errorCode }`; list trả `items, total, page, pageSize, totalPages`; tiền là decimal string `numeric(19,4)`, tiền tệ ví là `VND`.
- Thao tác ghi tiền cần `Idempotency-Key`, chạy trong DB transaction có khoá dòng ví, ghi ledger.
- Mọi thao tác ghi của admin để lại `AdminAuditLog`; secret và payload nhạy cảm được che.
- Mỗi endpoint mới cần file hợp đồng riêng theo 10 mục (Hiến pháp mục VI). Spec này chỉ nêu đường dẫn dự kiến.
- Đánh dấu FR: **[Đã làm]**, **[Một phần]**, **[Chưa làm]**; nhóm ưu tiên P1/P2/P3.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dashboard có doanh thu và lợi nhuận (Priority: P1)

Là chủ shop, tôi muốn thấy thành viên mới, số đơn, doanh thu và lợi nhuận theo bốn mốc hôm nay, tuần này,
tháng này, toàn thời gian, cùng danh sách đơn và nạp gần đây, để biết shop đang lãi hay lỗ.

**Why this priority**: Là màn hình đầu tiên của chủ shop; lợi nhuận cần giá vốn nên phải làm sớm để dữ liệu đơn mới bắt đầu có snapshot giá vốn.

**Independent Test**: Tạo sản phẩm có giá vốn, mua 2 đơn, hoàn 1 đơn; gọi `GET /api/v1/admin/dashboard/overview` và kiểm tra doanh thu, giá vốn, lợi nhuận đúng theo quy tắc đã chốt.

**Acceptance Scenarios**:

1. **Given** nick có `costPrice = 60000` có giá bán `100000`, một đơn `PAID` đã bán nick đó, **When** admin gọi `GET /api/v1/admin/dashboard/overview`, **Then** mốc chứa đơn đó có `revenue = 100000`, `cost = 60000`, `profit = 40000`.
2. **Given** đơn có 3 nick giá vốn `60000`, `80000`, `5000`, **When** tính lợi nhuận, **Then** giá vốn = `145000` (tổng `costPrice` của đúng các nick đã bán) chụp tại thời điểm bán; sửa giá vốn sau đó không đổi đơn cũ.
3. **Given** đơn có nick chưa nhập giá vốn (`costPrice = null`), **When** tính lợi nhuận, **Then** coi giá vốn nick đó là `0` và đánh dấu `costMissing = true` ở đơn/tổng hợp để admin biết số liệu chưa đầy đủ.
4. **Given** một đơn đã hoàn tiền, **When** tính, **Then** xử lý theo quyết định ở Open Questions (mặc định: loại khỏi doanh thu và giá vốn).
5. **Given** `USER` gọi endpoint, **When** xử lý, **Then** `403 FORBIDDEN`.

---

### User Story 2 - Điều chỉnh số dư thủ công (Priority: P1)

Là chủ shop, tôi muốn cộng hoặc trừ số dư ví của một khách kèm lý do bắt buộc (bù lỗi, thưởng, thu hồi nhầm),
để xử lý tình huống ngoài luồng mà vẫn truy vết được.

**Why this priority**: Là công cụ tiền nhạy cảm nhất; thiếu nó admin sẽ sửa DB tay, vi phạm BIZ-16.

**Independent Test**: Gọi `POST /api/v1/admin/accounts/:id/balance-adjustments` cộng 50.000, trừ 20.000, trừ vượt số dư, lặp cùng `Idempotency-Key`; đối chiếu ví, ledger, audit.

**Acceptance Scenarios**:

1. **Given** ví 100.000, **When** admin cộng `50000` với `reason` hợp lệ và `Idempotency-Key`, **Then** ví 150.000, có đúng một dòng ledger loại điều chỉnh (trước 100.000, đổi +50.000, sau 150.000, kèm `reason` và `adminId`) và một audit log.
2. **Given** ví 30.000, **When** admin trừ `50000`, **Then** `422 INSUFFICIENT_FUNDS`, ví và ledger không đổi.
3. **Given** cùng `Idempotency-Key` gửi lại, **When** xử lý, **Then** trả kết quả cũ, không ghi ledger lần hai.
4. **Given** `reason` rỗng hoặc ngắn hơn 5 ký tự, **When** gửi, **Then** `422 VALIDATION_ERROR`.
5. **Given** hai request trừ đồng thời, **When** tổng vượt số dư, **Then** chỉ request đầu thành công, ví không âm.
6. **Given** `amount` bằng `0`, âm, hoặc có quá 4 chữ số thập phân, **When** gửi, **Then** `422 VALIDATION_ERROR`.

---

### User Story 3 - Nhật ký hoạt động người dùng (Priority: P1)

Là chủ shop, tôi muốn xem nhật ký hành động của khách (đăng nhập, mua hàng, nạp tiền, đổi mật khẩu...) kèm IP và
thiết bị, lọc được theo người dùng, hành động, khoảng ngày, để điều tra gian lận.

**Why this priority**: Là nền cho chống brute force (US7) và hỗ trợ khiếu nại.

**Independent Test**: Đăng nhập, mua, đổi mật khẩu bằng một khách; gọi `GET /api/v1/admin/activity-logs?accountId=...` và thấy đủ dòng với IP, `userAgent`.

**Acceptance Scenarios**:

1. **Given** khách đăng nhập thành công/thất bại, **When** admin xem log, **Then** có dòng `LOGIN_SUCCESS`/`LOGIN_FAILED` kèm IP, `userAgent`, thời gian.
2. **Given** khách mua hàng, nạp tiền, đổi mật khẩu, **When** xem log, **Then** có các dòng `PURCHASE`, `DEPOSIT`, `PASSWORD_CHANGED` tham chiếu id liên quan.
3. **Given** bộ lọc `action`, `accountId`, `from`, `to`, `ip`, **When** gọi list, **Then** kết quả đúng bộ lọc, phân trang chuẩn.
4. **Given** log, **When** trả về, **Then** không chứa mật khẩu, token, payload hàng số.
5. **Given** admin gọi API sửa hoặc xoá một dòng log, **When** xử lý, **Then** không tồn tại endpoint đó (log chỉ ghi thêm, dọn theo chính sách giữ log).

---

### User Story 4 - Cài đặt hệ thống (Priority: P1)

Là chủ shop, tôi muốn chỉnh cấu hình shop qua API admin: thông tin SEO và liên hệ, chế độ bảo trì, thời gian chờ
giữa hai lần mua, VAT, tự hoàn tiền khi lỗi tích hợp, banner thông báo, nội dung chính sách/FAQ/liên hệ, SMTP và bot Telegram.

**Why this priority**: Nhiều tính năng khác (bảo trì, cooldown, bật/tắt nạp, SMTP cho email) đọc cấu hình từ đây.

**Independent Test**: `PUT /api/v1/admin/settings/{group}` rồi `GET`; bật bảo trì và kiểm tra API khách trả `503 MAINTENANCE`; lưu SMTP và kiểm tra response che secret.

**Acceptance Scenarios**:

1. **Given** admin gửi nhóm `general` (`siteTitle`, `siteDescription`, `contactEmail`, `hotline`, `address`), **When** lưu, **Then** `GET` trả giá trị mới và audit ghi diff.
2. **Given** `maintenanceMode = true`, **When** khách gọi API công khai (trừ đăng nhập và `/admin/*`), **Then** `503 MAINTENANCE`, admin vẫn dùng bình thường.
3. **Given** `purchaseCooldownSeconds = 30`, **When** cùng khách mua hai lần trong 30 giây, **Then** lần hai `429 PURCHASE_COOLDOWN`.
4. **Given** `vatPercent` ngoài `[0, 100]`, **When** lưu, **Then** `422 VALIDATION_ERROR`.
5. **Given** `autoRefundOnIntegrationError = true`, **When** giao hàng/tích hợp nhà cung cấp lỗi, **Then** hệ thống hoàn tiền đơn qua đường refund có sẵn với idempotency; tắt thì chỉ báo lỗi cho admin.
6. **Given** admin lưu `smtp.password` hoặc `telegram.botToken`, **When** `GET`, **Then** trả `passwordConfigured: true`, không bao giờ trả giá trị gốc; audit cũng che.
7. **Given** nội dung chính sách/FAQ/liên hệ, **When** lưu, **Then** khách đọc qua endpoint công khai chỉ đọc; HTML được làm sạch trước khi lưu.

---

### User Story 5 - Quản lý thành viên nâng cao (Priority: P1)

Là chủ shop, tôi muốn xem danh sách thành viên kèm số dư, tổng đã nạp, trạng thái, lần hoạt động gần nhất; đăng
xuất mọi phiên của một thành viên; reset 2FA nếu hệ thống có.

**Why this priority**: Cần khi xử lý tài khoản bị lộ hoặc khiếu nại; phần lớn dữ liệu đã có sẵn.

**Independent Test**: Gọi `GET /api/v1/admin/accounts` và kiểm tra các cột mới; gọi `POST /api/v1/admin/accounts/:id/revoke-sessions` rồi dùng refresh token cũ.

**Acceptance Scenarios**:

1. **Given** danh sách thành viên, **When** gọi `GET /api/v1/admin/accounts`, **Then** mỗi dòng có `walletBalance`, `totalDeposited`, `status`, `lastActiveAt` và lọc được theo `status`, từ khoá.
2. **Given** thành viên có nhiều phiên, **When** admin `POST .../revoke-sessions`, **Then** mọi `AuthSession` bị thu hồi, refresh token cũ nhận `401`.
3. **Given** admin tự thu hồi phiên của chính mình, **When** xử lý, **Then** cho phép nhưng ghi audit.
4. **Given** admin khoá hoặc hạ quyền admin cuối cùng, **When** xử lý, **Then** bị từ chối (liên kết spec 004 FR-023).
5. **Given** reset 2FA, **When** chưa có tính năng 2FA trong BE, **Then** hạng mục không triển khai (xem Open Questions).

---

### User Story 6 - Nạp thủ công và bật/tắt phương thức nạp (Priority: P2)

Là khách, tôi muốn gửi yêu cầu nạp thủ công (số tiền, ghi chú hoặc ảnh chứng từ) khi không dùng SePay; là chủ shop,
tôi muốn duyệt hoặc từ chối kèm lý do, cấu hình trang hướng dẫn nạp thủ công và bật/tắt từng phương thức.

**Why this priority**: Mở thêm đường nạp khi SePay lỗi hoặc khách chuyển khoản sai nội dung.

**Independent Test**: Khách `POST /api/v1/deposits/manual`, admin `POST /api/v1/admin/manual-deposits/:id/approve`, kiểm tra ví, ledger, idempotency; tắt phương thức rồi thử tạo lại.

**Acceptance Scenarios**:

1. **Given** phương thức thủ công đang bật, **When** khách gửi `amount` trong `[minAmount, maxAmount]`, `note`, ảnh chứng từ, **Then** tạo yêu cầu `PENDING`, chưa đổi ví.
2. **Given** yêu cầu `PENDING`, **When** admin duyệt với `Idempotency-Key`, **Then** ví cộng `amount`, một dòng ledger loại `MANUAL_DEPOSIT` tham chiếu yêu cầu, trạng thái `APPROVED`, audit có `adminId`.
3. **Given** yêu cầu `PENDING`, **When** admin từ chối không có `reason`, **Then** `422 VALIDATION_ERROR`; có `reason` thì `REJECTED`, ví không đổi.
4. **Given** yêu cầu đã `APPROVED` hoặc `REJECTED`, **When** duyệt/từ chối lần nữa với key khác, **Then** `409 CONFLICT`; cùng key thì trả kết quả cũ.
5. **Given** phương thức bị tắt, **When** khách tạo yêu cầu, **Then** `403 PAYMENT_METHOD_DISABLED`; SePay tắt thì `POST /api/v1/deposits` tương tự.
6. **Given** admin cấu hình trang hướng dẫn (tiêu đề, nội dung, trạng thái), **When** khách xem `GET /api/v1/deposits/config`, **Then** thấy các phương thức đang bật và hướng dẫn tương ứng.
7. **Given** khách đã có 3 yêu cầu `PENDING`, **When** gửi thêm, **Then** `429` (giới hạn chống spam, mặc định 3).

---

### User Story 7 - Block IP và chống brute force (Priority: P2)

Là chủ shop, tôi muốn chặn IP thủ công và tự động khoá IP/tài khoản khi bị dò mật khẩu, để bảo vệ tài khoản khách.

**Why this priority**: Bảo vệ tài khoản và tiền; phụ thuộc nhật ký ở US3.

**Independent Test**: Gửi N lần đăng nhập sai trong 15 phút từ một IP, kiểm tra IP bị khoá; admin gỡ IP và đăng nhập lại được.

**Acceptance Scenarios**:

1. **Given** admin thêm IP với `reason`, **When** `POST /api/v1/admin/blocked-ips`, **Then** mọi API công khai từ IP đó nhận `403 IP_BLOCKED`; IP sai định dạng nhận `422`.
2. **Given** cấu hình `maxFailedLoginsPerIp = 10` trong 15 phút, **When** một IP đăng nhập sai lần thứ 10, **Then** IP bị khoá tự động, ghi `attempts` và `reason`.
3. **Given** cấu hình tương tự cho OTP sai và yêu cầu quên mật khẩu, **When** vượt ngưỡng, **Then** khoá IP như trên.
4. **Given** `maxFailedLoginsPerAccount = 5`, **When** một tài khoản đăng nhập sai lần thứ 5, **Then** tài khoản bị khoá tạm thời (mặc định 15 phút), đăng nhập đúng trong thời gian khoá vẫn bị từ chối.
5. **Given** admin gỡ IP (đơn hoặc hàng loạt), **When** xử lý, **Then** IP truy cập lại được và có audit.
6. **Given** IP của chính admin bị khoá, **When** admin đăng nhập, **Then** vẫn bị chặn như mọi IP (không có ngoại lệ ngầm); cần gỡ khoá qua DB/CLI vận hành. [NEEDS CLARIFICATION: có cần danh sách IP cho phép của admin không?]

---

### User Story 8 - Khuyến mãi nạp tiền (Priority: P2)

Là chủ shop, tôi muốn đặt các mốc "nạp từ X được cộng thêm Y%" để khuyến khích nạp.

**Why this priority**: Kích cầu nạp; chỉ cần ledger và cấu hình mốc.

**Independent Test**: Tạo mốc 100.000 → 5%; nạp 200.000 qua SePay; kiểm tra ví +210.000 với hai dòng ledger.

**Acceptance Scenarios**:

1. **Given** mốc `minAmount = 100000`, `bonusPercent = 5` đang bật, **When** một lần nạp thành công `200000`, **Then** ví +200.000 (dòng `DEPOSIT`) và +10.000 (dòng `DEPOSIT_BONUS` riêng, tham chiếu dòng nạp).
2. **Given** nhiều mốc cùng thoả, **When** nạp, **Then** áp mốc cao nhất (theo Open Questions), không cộng dồn.
3. **Given** callback SePay lặp, **When** xử lý, **Then** thưởng chỉ ghi một lần (idempotency theo giao dịch gốc).
4. **Given** `bonusPercent` ngoài `(0, 100]` hoặc `minAmount <= 0`, **When** lưu mốc, **Then** `422 VALIDATION_ERROR`; hai mốc trùng `minAmount` nhận `409 CONFLICT`.
5. **Given** nạp thấp hơn mốc thấp nhất, **When** nạp, **Then** không có thưởng.

---

### User Story 9 - Thao tác kho hàng loạt, giới hạn mua, ưu tiên bán (Priority: P2)

Là chủ shop, tôi muốn xoá hàng loạt, chuyển item sang Kho khác, xuất kho ra `.txt`/`.csv`, đặt mua
tối thiểu/tối đa và thứ tự bán cũ nhất hoặc mới nhất trước, xuất danh sách sản phẩm.

**Why this priority**: Giảm công vận hành khi kho lớn, nhưng không chặn việc bán.

**Independent Test**: Nhập 5 item, `POST /api/v1/admin/inventory-items/bulk-delete`, `bulk-move`, `export`; mua theo từng chế độ ưu tiên.

**Acceptance Scenarios**:

1. **Given** danh sách `ids` (tối đa 500) toàn `AVAILABLE`, **When** bulk delete, **Then** item bị xoá mềm, trả số lượng đã xử lý; có item `SOLD` hoặc `RESERVED` thì bỏ qua và liệt kê `skipped` kèm lý do (không bao giờ xoá hàng `SOLD`, BIZ-10).
2. **Given** bulk move sang Kho khác, **When** xử lý, **Then** chỉ item `AVAILABLE` được chuyển, Kho đích phải tồn tại, kết quả trả `moved` và `skipped`.
3. **Given** xuất kho, **When** admin gọi `export?format=txt|csv`, **Then** mặc định payload bị che; chỉ khi `includePayload=true` mới trả payload thật, và khi đó ghi audit (ai, bao nhiêu item, bộ lọc) mà không ghi nội dung payload.
4. **Given** sản phẩm có `minPurchaseQty = 2`, `maxPurchaseQty = 10`, **When** khách mua 1 hoặc 11, **Then** `422 VALIDATION_ERROR` với mã `PURCHASE_QUANTITY_OUT_OF_RANGE`.
5. **Given** `sellOrder = OLDEST_FIRST` (hoặc `NEWEST_FIRST`), **When** checkout lấy hàng, **Then** item được chọn theo `createdAt` đúng thứ tự, vẫn khoá an toàn khi mua đồng thời.
6. **Given** `GET /api/v1/admin/products/export`, **When** gọi, **Then** trả `.csv` (tên, danh mục, giá bán, giá vốn, tồn kho, trạng thái), không chứa payload kho.
7. **Given** `USER` gọi bất kỳ endpoint trên, **When** xử lý, **Then** `403`.

---

### User Story 10 - Báo cáo bán chạy và trạng thái cron (Priority: P2)

Là chủ shop, tôi muốn xem top sản phẩm bán chạy và trạng thái các job nền (đối soát SePay, outbox, email queue...) với lần chạy gần nhất.

**Why this priority**: Giúp ra quyết định nhập hàng và phát hiện job chết.

**Independent Test**: `GET /api/v1/admin/reports/top-products?period=month`, `GET /api/v1/admin/jobs`.

**Acceptance Scenarios**:

1. **Given** các đơn đã thanh toán, **When** gọi top bán chạy với `period` và `limit`, **Then** trả danh sách sắp xếp giảm dần theo số lượng bán, kèm doanh thu và lợi nhuận.
2. **Given** các job nền đã đăng ký, **When** gọi `GET /api/v1/admin/jobs`, **Then** mỗi job có `name`, `lastRunAt`, `lastStatus` (`SUCCESS`/`FAILED`), `lastError` đã che, `intervalSeconds`.
3. **Given** job chưa từng chạy, **When** xem, **Then** `lastRunAt = null`, không lỗi.

---

### User Story 11 - Blog và chuyên mục blog (Priority: P3)

Là chủ shop, tôi muốn đăng bài hướng dẫn/tin tức để phục vụ SEO.

**Why this priority**: Nội dung phụ trợ, không ảnh hưởng tiền.

**Independent Test**: CRUD `/api/v1/admin/blog-posts` và `/api/v1/admin/blog-categories`; khách đọc bài `PUBLISHED` qua endpoint công khai.

**Acceptance Scenarios**:

1. **Given** bài có `title`, `slug`, `content`, `categoryId`, `status` (`DRAFT`/`PUBLISHED`), **When** admin tạo, **Then** `slug` duy nhất, trùng thì `409 CONFLICT`.
2. **Given** bài `DRAFT`, **When** khách xem công khai, **Then** `404`.
3. **Given** xoá chuyên mục còn bài, **When** xử lý, **Then** `409 CONFLICT`.
4. **Given** nội dung HTML, **When** lưu, **Then** được làm sạch (không script).

---

### User Story 12 - Affiliate riêng của shop (Priority: P3)

Là khách, tôi muốn có link giới thiệu, nhận hoa hồng theo tiền nạp của người được giới thiệu và gửi yêu cầu rút;
là chủ shop, tôi muốn cấu hình tỉ lệ, theo dõi click/đăng ký/hoa hồng và duyệt yêu cầu rút.

**Why this priority**: Tăng trưởng, nhưng đụng tiền nên làm sau khi ledger nạp thủ công ổn định.

**Independent Test**: Khách A lấy link, khách B đăng ký qua link và nạp 100.000 với tỉ lệ 5%; A có hoa hồng 5.000; A rút, admin duyệt.

**Acceptance Scenarios**:

1. **Given** chương trình bật và `commissionPercent = 5`, **When** người được giới thiệu nạp thành công `100000`, **Then** ghi một dòng sổ hoa hồng `+5000` cho người giới thiệu, idempotent theo giao dịch nạp.
2. **Given** khách tự dùng link của mình, **When** đăng ký, **Then** không phát sinh hoa hồng.
3. **Given** yêu cầu rút dưới `minWithdrawAmount` hoặc vượt hoa hồng khả dụng, **When** gửi, **Then** `422`.
4. **Given** yêu cầu rút `PENDING`, **When** admin duyệt với `Idempotency-Key`, **Then** trừ hoa hồng khả dụng, ghi sổ hoa hồng, trạng thái `APPROVED`; từ chối cần `reason`.
5. **Given** người giới thiệu đã nhận hoa hồng, **When** admin hoàn nạp của người được giới thiệu, **Then** xử lý theo Open Questions, không để hoa hồng âm.
6. **Given** khoá liên kết Hoàn Phí 247 hay `cashback/referrals` của spec 004 US4, **When** triển khai affiliate, **Then** các route, bảng, mã và ledger cashback không bị đọc hay ghi bởi affiliate.

---

### User Story 13 - Email campaign (Priority: P3)

Là chủ shop, tôi muốn soạn chiến dịch email gửi cho nhóm khách và xem tiến trình gửi.

**Why this priority**: Marketing phụ trợ, cần SMTP từ US4.

**Independent Test**: Tạo chiến dịch gửi 3 người nhận, worker xử lý hàng đợi, kiểm tra tiến trình `3/3`.

**Acceptance Scenarios**:

1. **Given** SMTP chưa cấu hình, **When** admin bắt đầu chiến dịch, **Then** `409 SMTP_NOT_CONFIGURED`.
2. **Given** chiến dịch `name`, `subject`, `body`, `audience` (`ALL`/`HAS_DEPOSITED`), **When** `POST .../start`, **Then** tạo hàng đợi thư, gửi bất đồng bộ qua worker (không gửi trong request), trạng thái `RUNNING`.
3. **Given** một thư gửi lỗi, **When** worker xử lý, **Then** thử lại tối đa 3 lần rồi `FAILED`, chiến dịch vẫn tiếp tục.
4. **Given** chiến dịch đang chạy, **When** xem, **Then** có `total`, `sent`, `failed`, `status`.
5. **Given** khách đã tắt nhận email, **When** chọn người nhận, **Then** bị loại.

---

### User Story 14 - Ngôn ngữ, tiền tệ hiển thị và giao diện thương hiệu (Priority: P3)

Là chủ shop, tôi muốn cấu hình ngôn ngữ hiển thị, tiền tệ hiển thị với tỉ giá so với VND và logo, favicon, banner.

**Why this priority**: Chỉ ảnh hưởng hiển thị.

**Independent Test**: Thêm tiền tệ `USD` tỉ giá 25000; khách xem giá quy đổi; ví và đơn vẫn `VND`.

**Acceptance Scenarios**:

1. **Given** tiền tệ `code`, `name`, `rateToVnd`, `isDefault`, `status`, **When** lưu, **Then** `rateToVnd > 0`, `code` duy nhất, chỉ một mặc định.
2. **Given** khách chọn tiền tệ hiển thị, **When** xem giá, **Then** giá quy đổi chỉ để tham khảo; ví, ledger, checkout, hoá đơn luôn `VND`.
3. **Given** URL logo, favicon, banner, **When** lưu, **Then** chỉ nhận URL `https` hợp lệ.
4. **Given** ngôn ngữ, **When** lưu, **Then** chỉ có `code`, `name`, `status`, `isDefault`; không đổi dữ liệu nghiệp vụ.

---

### Edge Cases

- Điều chỉnh số dư khi ví không tồn tại: tạo ví theo quy tắc hiện có hoặc `404`; không ghi ledger mồ côi.
- Hai admin cùng duyệt một yêu cầu nạp thủ công: một thành công, một nhận `409`; ví chỉ cộng một lần.
- Callback SePay tới đúng lúc admin duyệt thủ công cùng khoản: chống trùng bằng mã giao dịch/ghi chú; xử lý đối soát qua `wallets/reconciliation`.
- Đổi giá vốn giữa chừng không đổi lợi nhuận đơn cũ (snapshot).
- Bảo trì bật: callback thanh toán (SePay webhook) vẫn phải được nhận để không mất tiền khách.
- IP sau proxy: lấy IP thật từ cấu hình `trust proxy`, không tin tuỳ tiện header do client gửi. [NEEDS CLARIFICATION: hạ tầng triển khai dùng proxy nào?]
- Nhật ký hoạt động tăng nhanh: cần phân trang, chỉ mục theo `accountId`, `createdAt`, và chính sách giữ log.
- Xuất kho lớn: giới hạn số dòng mỗi lần xuất, xuất theo luồng để không tràn bộ nhớ.
- Xoá tài khoản có số dư/ledger: giữ nguyên theo BIZ-23, chỉ vô hiệu hoá.

## Requirements *(mandatory)*

### Functional Requirements

Chung:

- **FR-001** **[Một phần]** (P1): Mọi route admin mới nằm dưới `/api/v1/admin/...` và qua guard `ADMIN`; trả `401` cho guest và `403` cho `USER`. Các route admin hiện có đã tuân theo; route mới phải có test truy cập.
- **FR-002** **[Đã làm]** (P1): Role chỉ `USER`/`ADMIN`. Spec này **không** thêm STAFF, role tuỳ biến hay ma trận quyền; trang "Admin Role" của trang mẫu cố ý loại, spec 004 FR-003 giữ nguyên.
- **FR-003** **[Một phần]** (P1): Mọi thao tác ghi của admin ghi `AdminAuditLog` (ai, hành động, đối tượng, diff đã che secret). Hiện đã có entity và `GET /admin/audit-logs`; phải bổ sung cho các thao tác mới.

Dashboard và giá vốn (US1):

- **FR-004** **[Chưa làm]** (P1): Mỗi `InventoryItem` có `costPrice` (decimal string, `>= 0`, cho phép `null` khi chưa biết; `0` là giá vốn thật bằng 0). Admin đặt khi tạo/sửa nick, hoặc **nhập hàng loạt tài khoản TikTok từ file `.txt` / `.xlsx` (Excel)** với Preview 5 dòng, map cột (`payload` / `publicMetadata` / `costPrice` / `price` từng dòng hoặc 1 giá vốn chung cả lô / `ignore`), kiểm tra lệch cột và lưu Preset nguồn hàng (thay thế `PurchaseBatch` + `CostTier` thủ công cũ). Chỉ áp dụng cho sản phẩm TikTok (không áp dụng cho Buff tương tác, `BIZ-UI-03`). Chỉ API admin trả `costPrice`.
- **FR-005** **[Chưa làm]** (P1): Dòng đơn chụp snapshot `totalCost` = tổng `costPrice` của các nick đã bán trong dòng, kèm `costMissing`. Chụp trong cùng transaction chuyển nick sang `SOLD` (checkout ví, hoặc xác nhận SePay Direct); sửa `costPrice` sau không đổi đơn cũ.
- **FR-006** **[Một phần]** (P1): `GET /api/v1/admin/dashboard/overview` trả cho 4 mốc `today|week|month|all`: `newMembers`, `orders`, `revenue`, `cost`, `profit`, `costMissing`; cùng 10 đơn và 10 lần nạp gần nhất. Hiện endpoint đã có, chưa có lợi nhuận. Lợi nhuận = doanh thu đơn đã thanh toán trừ giá vốn.
- **FR-007** **[Chưa làm]** (P1): Quy tắc đơn hoàn tiền và múi giờ mốc thời gian theo quyết định ở Open Questions; mặc định `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai.

Điều chỉnh số dư (US2):

- **FR-008** **[Chưa làm]** (P1): `POST /api/v1/admin/accounts/:id/balance-adjustments` nhận `direction` (`CREDIT`/`DEBIT`), `amount` (> 0, tối đa 4 chữ số thập phân), `reason` (bắt buộc, 5 đến 500 ký tự), header `Idempotency-Key` bắt buộc.
- **FR-009** **[Chưa làm]** (P1): Điều chỉnh chạy trong một transaction có khoá dòng ví, ghi đúng một dòng `WalletTransaction` (`type` `CREDIT`/`DEBIT`, `purpose` `ADMIN_ADJUSTMENT`) (trước, đổi, sau, `reason`, `adminId`) và một audit log. Lặp cùng key trả kết quả cũ.
- **FR-010** **[Chưa làm]** (P1): Trừ vượt số dư bị từ chối `422 INSUFFICIENT_FUNDS` (theo quy ước API; code hiện trả `400 INSUFFICIENT_BALANCE` ở checkout, cần thống nhất khi làm); số dư không bao giờ âm kể cả khi đồng thời.
- **FR-011** **[Chưa làm]** (P1): Không có endpoint sửa hoặc xoá dòng ledger; sửa sai bằng điều chỉnh ngược chiều.

Nhật ký hoạt động (US3):

- **FR-012** **[Chưa làm]** (P1): Bảng `UserActivityLog` ghi `accountId`, `action`, `ipAddress`, `userAgent`, `refType`, `refId`, `createdAt` cho `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `PURCHASE`, `DEPOSIT`, `PASSWORD_CHANGED`, `PROFILE_UPDATED`.
- **FR-013** **[Chưa làm]** (P1): `GET /api/v1/admin/activity-logs` lọc theo `accountId`, `action`, `ip`, `from`, `to`, phân trang chuẩn; sắp xếp mới nhất trước.
- **FR-014** **[Chưa làm]** (P1): Log không chứa mật khẩu, token, payload hàng số; chỉ ghi thêm, không có API sửa. Dọn log theo chính sách giữ log ở Open Questions.

Cài đặt hệ thống (US4):

- **FR-015** **[Một phần]** (P1): API `GET/PUT /api/v1/admin/settings/{group}` cho các nhóm `general`, `maintenance`, `purchase`, `tax`, `notice`, `content`, `smtp`, `telegram`, `security` (US7), `payment` (US6), `affiliate` (US12), `branding` (US14), dựa trên `SystemSetting` hiện có. Giá trị validate theo schema từng nhóm.
- **FR-016** **[Chưa làm]** (P1): `maintenanceMode` bật thì API công khai trả `503 MAINTENANCE`; `/admin/*`, đăng nhập và webhook thanh toán vẫn hoạt động.
- **FR-017** **[Chưa làm]** (P1): `purchaseCooldownSeconds` (0 đến 3600) áp cho checkout theo tài khoản; vi phạm trả `429 PURCHASE_COOLDOWN`.
- **FR-018** **[Chưa làm]** (P1): `vatPercent` (0 đến 100, tối đa 2 chữ số thập phân) lưu và hiển thị; cách áp vào giá checkout cần chốt. [NEEDS CLARIFICATION: VAT cộng thêm vào giá hay đã gồm trong giá?]
- **FR-019** **[Chưa làm]** (P1): `autoRefundOnIntegrationError` bật thì lỗi nhà cung cấp/tích hợp kích hoạt hoàn tiền qua đường refund có sẵn (idempotent).
- **FR-020** **[Chưa làm]** (P1): Secret (`smtp.password`, `telegram.botToken`) chỉ ghi, response trả `...Configured: boolean`, mã hoá khi lưu, che trong audit (Hiến pháp III).
- **FR-021** **[Chưa làm]** (P1): Endpoint công khai chỉ đọc cho banner thông báo, chính sách, FAQ, liên hệ, thông tin SEO; không lộ cài đặt nội bộ. HTML được làm sạch trước khi lưu.

Thành viên (US5):

- **FR-022** **[Một phần]** (P1): `GET /api/v1/admin/accounts` bổ sung `walletBalance`, `totalDeposited`, `status`, `lastActiveAt`, lọc theo `status` và từ khoá. Hiện CRUD đã có, chưa có các cột này.
- **FR-023** **[Chưa làm]** (P1): `POST /api/v1/admin/accounts/:id/revoke-sessions` thu hồi mọi `AuthSession` của tài khoản, ghi audit.
- **FR-024** **[Hoãn]** (P1): Reset 2FA. Identity hiện không có 2FA cho tài khoản shop (2FA duy nhất trong code là bước đăng nhập Hoàn Phí của `cashback`), nên chưa làm. Khi nào thêm 2FA thì bổ sung reset có audit.
- **FR-025** **[Chưa làm]** (P1): Spec 004 FR-023 (bảo vệ admin hoạt động cuối cùng) áp dụng cho mọi thao tác khoá/xoá/đổi role ở đây.

Nạp thủ công (US6):

- **FR-026** **[Chưa làm]** (P2): `POST /api/v1/deposits/manual` nhận `amount`, `note`, `proofUrl` tuỳ chọn, `Idempotency-Key`; tạo yêu cầu `PENDING`, không đổi ví. `amount` nằm trong `[minAmount, maxAmount]` của phương thức.
- **FR-027** **[Chưa làm]** (P2): `POST /api/v1/admin/manual-deposits/:id/approve` cộng ví qua cùng đường ledger (`purpose` `MANUAL_DEPOSIT`), idempotent theo `Idempotency-Key` và theo id yêu cầu; không cộng hai lần.
- **FR-028** **[Chưa làm]** (P2): `POST /api/v1/admin/manual-deposits/:id/reject` yêu cầu `reason`; yêu cầu đã xử lý trả `409 CONFLICT`.
- **FR-029** **[Chưa làm]** (P2): `GET /api/v1/admin/manual-deposits` lọc theo `status`, `accountId`, khoảng ngày.
- **FR-030** **[Một phần]** (P2): Phương thức nạp (`SEPAY`, `MANUAL`) bật/tắt riêng; tắt thì tạo mới bị `403 PAYMENT_METHOD_DISABLED`; webhook SePay cho giao dịch đã tạo vẫn xử lý. `GET /deposits/config` hiện có, cần phản ánh trạng thái bật/tắt.
- **FR-031** **[Chưa làm]** (P2): Admin cấu hình trang hướng dẫn nạp thủ công (`title`, `content`, `status`) và `minAmount`, `maxAmount`.
- **FR-032** **[Chưa làm]** (P2): Mỗi khách tối đa 3 yêu cầu nạp thủ công `PENDING` cùng lúc (cấu hình được).

Chống brute force (US7):

- **FR-033** **[Chưa làm]** (P2): Bảng `BlockedIp` (`ip`, `reason`, `attempts`, `blockedUntil` hoặc vĩnh viễn, `source` `MANUAL`/`AUTO`); CRUD `/api/v1/admin/blocked-ips` gồm thêm, liệt kê, gỡ đơn và hàng loạt.
- **FR-034** **[Chưa làm]** (P2): IP bị chặn nhận `403 IP_BLOCKED` ở mọi API công khai; kiểm tra đặt ở middleware/guard chung.
- **FR-035** **[Chưa làm]** (P2): Cài đặt `security`: số lần đăng nhập sai tối đa trong 15 phút theo IP; vượt thì khoá IP tự động. OTP và quên mật khẩu chưa có trong BE, nên ngưỡng cho chúng chỉ áp khi các luồng đó được thêm.
- **FR-036** **[Chưa làm]** (P2): Số lần đăng nhập sai tối đa theo tài khoản (mặc định 5); vượt thì khoá tạm thời (mặc định 15 phút), đăng nhập đúng trong thời gian khoá vẫn bị từ chối.
- **FR-037** **[Chưa làm]** (P2): Thông báo lỗi đăng nhập không tiết lộ tài khoản có tồn tại; mọi lần khoá tự động ghi vào nhật ký hoạt động và audit.

Khuyến mãi nạp (US8):

- **FR-038** **[Chưa làm]** (P2): Bảng `DepositPromotionTier` (`minAmount`, `bonusPercent`, `active`); CRUD `/api/v1/admin/deposit-promotions`; `minAmount > 0`, `bonusPercent` trong `(0, 100]`, `minAmount` duy nhất giữa các mốc.
- **FR-039** **[Chưa làm]** (P2): Khi nạp thành công, tiền thưởng ghi bằng một dòng ledger riêng `purpose` `DEPOSIT_BONUS`, tham chiếu giao dịch nạp qua cột tham chiếu mới (không dùng lại `payment_transaction_id` vốn unique), cùng transaction với dòng nạp, idempotent theo giao dịch gốc.
- **FR-040** **[Chưa làm]** (P2): Nhiều mốc cùng thoả thì áp mốc cao nhất; làm tròn xuống đến đồng (`VND`). Áp cho cả SePay và nạp thủ công trừ khi quyết định khác ở Open Questions.

Kho và sản phẩm (US9):

- **FR-041** **[Chưa làm]** (P2): `POST /api/v1/admin/inventory-items/bulk-delete` (tối đa 500 id) chuyển item `AVAILABLE` sang `VOID` (xoá mềm; `InventoryItem` không có `deleted_at`); bỏ qua và liệt kê `skipped` với mọi item khác; không bao giờ xoá `SOLD` (BIZ-10).
- **FR-042** **[Chưa làm]** (P2): `POST /api/v1/admin/inventory-items/bulk-move` chuyển item `AVAILABLE` sang Kho đích (`targetProductId`); kết quả `moved`, `skipped`.
- **FR-043** **[Chưa làm]** (P2): `GET /api/v1/admin/inventory-items/export?format=txt|csv` mặc định che payload; `includePayload=true` mới trả payload thật và bắt buộc ghi audit (ai, số lượng, bộ lọc, không ghi nội dung). Giới hạn số dòng và xuất theo luồng. Danh sách/chi tiết/audit vẫn không lộ payload (BIZ-09).
- **FR-044** **[Chưa làm]** (P2): Sản phẩm có `minPurchaseQty >= 1` và `maxPurchaseQty >= minPurchaseQty`; checkout ngoài khoảng trả `422 PURCHASE_QUANTITY_OUT_OF_RANGE`.
- **FR-045** **[Chưa làm]** (P2): Sản phẩm có `sellOrder` (`OLDEST_FIRST` mặc định, `NEWEST_FIRST`); checkout chọn item theo `createdAt`, vẫn dùng khoá hoặc cập nhật có điều kiện để chống bán trùng.
- **FR-046** **[Chưa làm]** (P2): `GET /api/v1/admin/products/export` trả CSV danh sách sản phẩm, không chứa payload kho.

Báo cáo và job (US10):

- **FR-047** **[Một phần]** (P2): `GET /api/v1/admin/reports/top-products?period&limit` xếp theo số lượng bán. `reports/summary` hiện có, chưa có top bán chạy.
- **FR-048** **[Chưa làm]** (P2): `GET /api/v1/admin/jobs` trả mỗi job nền gồm `name`, `lastRunAt`, `lastStatus`, `lastError` đã che, `intervalSeconds`.

Blog (US11):

- **FR-049** **[Chưa làm]** (P3): CRUD `/api/v1/admin/blog-posts` (`title`, `slug` duy nhất, `thumbnailUrl`, `content`, `categoryId`, `status`, `viewCount`) và `/api/v1/admin/blog-categories`; xoá chuyên mục còn bài trả `409`.
- **FR-050** **[Chưa làm]** (P3): Endpoint công khai chỉ đọc bài `PUBLISHED`; tăng `viewCount` không cần đăng nhập, không gây ghi nặng.

Affiliate (US12):

- **FR-051** **[Chưa làm]** (P3): Entity riêng `AffiliateLink`, `AffiliateClick`, `AffiliateCommission` (sổ hoa hồng: trước, đổi, sau, lý do), `AffiliateWithdrawal`; không dùng chung bảng hay mã với `CashbackConnection` hay `SellerReferralCode` (spec 004 FR-016, FR-017).
- **FR-052** **[Chưa làm]** (P3): Cài đặt `affiliate`: bật/tắt, `commissionPercent` trên tiền nạp thành công, `minWithdrawAmount`.
- **FR-053** **[Chưa làm]** (P3): Hoa hồng ghi một lần cho mỗi giao dịch nạp (idempotent); không phát sinh khi tự giới thiệu.
- **FR-054** **[Chưa làm]** (P3): Yêu cầu rút `PENDING`; admin duyệt (idempotent, trừ hoa hồng khả dụng, không âm) hoặc từ chối có `reason`; endpoint admin `/api/v1/admin/affiliate/...`.
- **FR-055** **[Chưa làm]** (P3): Hoa hồng ngoài ví tiền mua hàng; nếu cho đổi hoa hồng thành số dư ví thì dùng dòng ledger riêng `purpose` `AFFILIATE_PAYOUT`. [NEEDS CLARIFICATION: rút ra ngoài hay chuyển vào ví?]

Email campaign (US13):

- **FR-056** **[Chưa làm]** (P3): CRUD chiến dịch `/api/v1/admin/email-campaigns` (`name`, `subject`, `body`, `audience`) và `POST .../start`; gửi bất đồng bộ qua hàng đợi và worker, không gửi trong request, không gọi SMTP trong DB transaction.
- **FR-057** **[Chưa làm]** (P3): Trạng thái `DRAFT`, `RUNNING`, `COMPLETED`, `FAILED`; tiến trình `total`, `sent`, `failed`; thư lỗi thử lại tối đa 3 lần.
- **FR-058** **[Chưa làm]** (P3): Thiếu SMTP thì `409 SMTP_NOT_CONFIGURED`; khách đã từ chối nhận email bị loại.

Hiển thị (US14):

- **FR-059** **[Chưa làm]** (P3): `Currency` (`code` duy nhất, `name`, `rateToVnd > 0`, `isDefault` duy nhất, `status`) chỉ để hiển thị; ví, ledger, checkout, đơn luôn `VND`.
- **FR-060** **[Chưa làm]** (P3): `Language` (`code`, `name`, `status`, `isDefault`) chỉ điều khiển hiển thị.
- **FR-061** **[Chưa làm]** (P3): Cài đặt `branding`: `logoLightUrl`, `logoDarkUrl`, `faviconUrl`, `bannerUrls[]`; chỉ nhận URL `https`.

### Key Entities

- **BalanceAdjustment** (dùng `WalletTransaction` với `purpose` `ADMIN_ADJUSTMENT`, thêm cột `reason`, `created_by_account_id`, `ref_type`, `ref_id`): `adminId`, `accountId`, `direction`, `amount`, `reason`, `idempotencyKey`.
- **InventoryItem.costPrice / OrderItem.totalCost**: giá vốn của từng nick và tổng giá vốn chụp lúc bán.
- **UserActivityLog**: nhật ký hoạt động khách có IP, thiết bị.
- **SystemSetting** (đã có): lưu các nhóm cài đặt; secret mã hoá.
- **ManualDepositRequest**: `accountId`, `amount`, `note`, `proofUrl`, `status`, `reviewedBy`, `reviewReason`, `ledgerId`.
- **Cấu hình phương thức nạp** (nhóm `payment` trong `SystemSetting`, không có bảng riêng): bật/tắt, `minAmount`, `maxAmount`, hướng dẫn cho `SEPAY` và `MANUAL`.
- **BlockedIp**: IP, lý do, số lần thử, hạn chặn, nguồn.
- **DepositPromotionTier**: mốc nạp và phần trăm thưởng.
- **JobStatus**: tên job, lần chạy cuối, kết quả.
- **BlogPost / BlogCategory**: nội dung blog.
- **AffiliateLink / AffiliateClick / AffiliateCommission / AffiliateWithdrawal**: chương trình giới thiệu riêng của shop.
- **EmailCampaign / EmailQueueItem**: chiến dịch và hàng đợi thư.
- **Currency / Language**: cấu hình hiển thị.
- **Hiện hữu liên quan**: `Account`, `AuthSession`, `Wallet`, `WalletTransaction`, `PaymentTransaction`, `InventoryItem`, `AdminAuditLog`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% route admin mới trả `401` cho guest và `403` cho `USER` (có test truy cập từng route).
- **SC-002**: Sau mọi chuỗi cộng/trừ/nạp/thưởng/hoàn đồng thời, tổng `ledger` của mỗi ví bằng số dư ví, và không ví nào âm (kiểm bằng `wallets/reconciliation` và concurrency test).
- **SC-003**: 0 dòng ledger thiếu `reason` hoặc loại cho điều chỉnh tay; 100% điều chỉnh có audit tương ứng.
- **SC-004**: Gửi lại cùng `Idempotency-Key` cho điều chỉnh, duyệt nạp thủ công, duyệt rút affiliate không tạo thêm dòng ledger nào.
- **SC-005**: Lợi nhuận dashboard khớp tính tay trên bộ dữ liệu mẫu (kể cả đơn hoàn và nick thiếu giá vốn).
- **SC-006**: Không response, log, audit hay file xuất mặc định nào chứa `encryptedPayload`, mật khẩu SMTP, token Telegram; test redaction đạt.
- **SC-007**: IP vượt ngưỡng sai bị khoá trong vòng 1 request sau khi chạm ngưỡng; gỡ khoá có hiệu lực ngay.
- **SC-008**: Nạp 1 lần có mốc khuyến mãi tạo đúng 2 dòng ledger (nạp, thưởng) và callback lặp không tạo thêm.
- **SC-009**: Bulk delete/move 500 item hoàn tất trong 5 giây và không bao giờ chạm item `SOLD`.
- **SC-010**: `npm run build`, `npm run lint`, test tích hợp trên PostgreSQL và migration up/down/up đạt trước khi giao.

## Assumptions

- Dự án giữ mô hình một chủ shop; không có CTV, STAFF hay role tuỳ biến.
- Ví chỉ dùng `VND`; tiền tệ khác chỉ hiển thị.
- Nạp tự động SePay (spec 004 US5) giữ nguyên; spec này chỉ thêm đường nạp thủ công và bật/tắt.
- `OutboxService` hiện chỉ có `enqueue`, chưa có consumer, và chưa có job nền ngoài `setInterval` của SePay. Email campaign (US13) và auto refund (FR-019) phải tự thêm worker; xem plan R14.
- Schema đổi bằng migration mới; không sửa migration cũ (Hiến pháp IV).
- Giao diện admin (FE) làm riêng; spec này chỉ định nghĩa hành vi API và quy tắc dữ liệu.

## Out of Scope

- Panel CTV/cộng tác viên: mâu thuẫn mô hình một chủ shop (spec 004).
- Cổng thanh toán nước ngoài, crypto, thẻ cào, MoMo, Paypal, Perfect Money: ngoài nhu cầu, thêm rủi ro tiền.
- Addon theme, giấy phép theme, Landing Page: chỉ của theme mẫu.
- Bot Telegram bán hàng: chỉ giữ bot nhận thông báo cho admin.
- Tích hợp Google Ads, Google Analytics, ChatGPT: không thuộc nghiệp vụ lõi.
- Đăng nhập thay người dùng (login-as-user): **bị từ chối** vì rủi ro bảo mật, vượt BIZ-05.
- Role/permission tuỳ biến (Admin Role): đã chốt chỉ `USER`/`ADMIN`.
- Check live tài khoản qua bên thứ ba: chưa quyết, xem Open Questions.
- **Mùa / Sự kiện (`seasons`)**, **Gói sản phẩm (`packages`)** và **Bán thử sản phẩm (`ProductTestCampaign`)**: đã chốt **gỡ bỏ hoàn toàn cả FE, BE và DB** (15/12/2026, `BIZ-UI-06`).
- **CRUD danh mục sản phẩm**: đã chốt loại bỏ; cố định 2 danh mục hardcoded là Sản phẩm TikTok và Sản phẩm Buff tương tác (`BIZ-UI-01`).

## Clarifications / Open Questions

1. ~~**Nơi lưu giá vốn**~~: chủ dự án chốt 14/12/2026, lưu theo từng nick (`InventoryItem.costPrice`). Từ 17/12/2026 (spec 008) giá bán cũng nằm theo từng nick (`InventoryItem.price`), không còn giá theo biến thể; cột `price` được thêm vào nhập hàng loạt. Xem FR-004, FR-005.
2. **Đơn hoàn tiền có tính vào doanh thu/lợi nhuận không**: đề xuất cũ là loại khỏi cả doanh thu và giá vốn, nhưng cách này làm nick chết hiện lãi 0 thay vì lỗ giá vốn. Cần chốt cho từng trường hợp: hoàn một phần, hoàn 100% do nick chết, hoàn 100% và trả nick về kho, đổi nick bảo hành.
3. **Múi giờ và đầu tuần** của các mốc dashboard: đề xuất `Asia/Ho_Chi_Minh`, thứ Hai.
4. **VAT** cộng thêm vào giá hay đã gồm trong giá; có xuất hoá đơn không (FR-018).
5. **Hoa hồng affiliate** tính trên tiền nạp gốc hay gồm thưởng khuyến mãi; xử lý khi nạp bị hoàn; chặn tự giới thiệu cách nào (cùng IP/thiết bị?); rút ra ngoài hay chuyển vào ví (FR-055).
6. **Khuyến mãi nạp** có áp cho nạp thủ công không; mốc cao nhất hay cộng dồn (FR-040).
7. ~~**2FA**~~: đã kiểm tra 05/12/2026, identity chưa có 2FA nên FR-024 hoãn.
8. **Check live tài khoản** bên thứ ba: làm hay không, dịch vụ nào, rủi ro lộ dữ liệu.
9. **Thời hạn giữ nhật ký hoạt động** và cách dọn.
10. **Xuất kho có payload thật**: có cần xác nhận lại mật khẩu admin hoặc giới hạn tần suất không.
11. **Danh sách IP cho phép của admin** để tránh tự khoá (US7 kịch bản 6).
12. **Hạ tầng proxy** để lấy IP thật cho chặn IP và nhật ký.
13. **Giới hạn số yêu cầu nạp thủ công `PENDING`** mỗi khách và mức nạp tối thiểu/tối đa mặc định.
