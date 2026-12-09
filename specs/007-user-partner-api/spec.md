# Đặc tả API bán lại cho USER

**Mã tính năng** `007-user-partner-api`  
**Ngày** 09/12/2026  
**Trạng thái** Bản nháp để triển khai

MMO Shopping cung cấp kho tài khoản TikTok và bán tài khoản cho `USER` qua ví trả trước. Khi bán lại, user sở hữu website/bot, đặt giá bán lẻ, thu tiền khách cuối và giao hàng trên kênh của mình. Trong tài liệu này, “đối tác” là user đang tích hợp API. Vai trò và quyền quản lý kho của chủ shop theo [spec 004](../004-single-owner-shop/spec.md) và [BIZ-01/02/05/07/13](../../docs/rule/business.md).

Nguồn nghiệp vụ và kỹ thuật nằm trong [nghiên cứu B2B](../../docs/research/b2b_apikey/b2b.md), [checkout và ví](../002-shopping-commerce-finance/spec.md), [trang quản trị](../005-admin-panel/spec.md) và [hiến pháp](../../.specify/memory/constitution.md).

## Kịch bản người dùng và kiểm thử

### US1 · USER tự cấp và thu hồi key (P1)

Tôi đăng nhập MMO Shopping, mở **Tích hợp API**, đặt tên key theo website/bot, chọn quyền cần thiết rồi sao chép key vào cấu hình backend của mình.

1. Tạo key trả secret một lần. Tải lại chỉ thấy tên, prefix, quyền và trạng thái. API key gọi được endpoint được cấp quyền.
2. Khi mất hoặc thay key, tôi tạo key thay thế rồi thu hồi key cũ. Request bắt đầu xác thực sau khi thu hồi hoàn tất nhận `401`. Lịch sử đơn vẫn hiện dưới key đã tạo đơn.
3. Tài khoản khác không đọc hay thu hồi được key của tôi. JWT và API key đi qua hai cơ chế xác thực riêng. Key bị thu hồi hoặc key của tài khoản bị khóa đều bị từ chối.

### US2 · Backend của USER mua và nhận đúng tài khoản từ kho (P1)

Tôi đồng bộ các tài khoản đang bán, dùng giá nhập của shop để định giá và gọi API mua đúng tài khoản khách đã chọn. Tôi tra lại đơn và lấy thông tin bàn giao khi cần.

1. Có một tài khoản, ví đủ tiền và giá trong giới hạn xác nhận. Đơn hoàn tất, ví bị trừ đúng một lần và payload bàn giao khớp tài khoản đã chọn.
2. Hai khách tranh cùng tài khoản qua website hoặc API. Chỉ một đơn mua được. Hết hàng, giá vượt giới hạn hoặc thiếu tiền đều không tạo đơn thành công hay trừ ví.
3. Mất response sau commit. Retry cùng request và `Idempotency-Key`, kể cả sau khi thay key trong cùng account, trả về cùng mã đơn. Đổi payload với cùng idempotency key trả `409`. Một mã đơn bên đối tác chỉ mua được một lần cho cùng account.
4. Tra cứu đối tác khác trả `404`. Key chỉ có quyền đọc đơn xem được metadata. Chỉ key có quyền nhận hàng mới lấy được payload của đơn hợp lệ thuộc account.

### US3 · USER theo dõi doanh số và chênh lệch (P1)

Khi backend của tôi ghi nhận khách đã trả tiền, đã nhận tài khoản hoặc được hoàn tiền, tôi đồng bộ số liệu theo mã đơn MMO. Tôi xem số tài khoản mua, số đã bán cho khách, tiền bán lẻ, giá nhập sau hoàn và chênh lệch gộp trên dashboard hoặc qua API báo cáo.

1. Một order mua giá `80000.0000`, đồng bộ đã thu `100000.0000`, đã giao, chưa hoàn. Dashboard hiển thị đã mua 1, đã bán 1 và chênh lệch gộp `20000.0000 VND`.
2. Đơn chưa được đồng bộ hiển thị **Chưa có dữ liệu bán lẻ**. Báo cáo đánh dấu phạm vi dữ liệu và giữ số mua/chi phí shop độc lập với độ phủ dữ liệu bán lẻ.
3. Cùng bản ghi bán lẻ gửi lặp giữ nguyên báo cáo. Bản cũ đến sau không thể ghi đè số liệu mới. Hoàn tiền của shop và hoàn tiền cho khách cuối thay đổi đúng phía tương ứng.

### US4 · ADMIN quan sát và đối soát (P1)

Tôi mở **Đối tác API**, xem key nào đã tạo đơn cho user nào, bao nhiêu tài khoản đã giao, số tiền shop đã ghi nhận từ ví, và khoản nạp SePay nào đã vào tài khoản shop.

1. Lọc theo user, key hoặc thời gian. Danh sách key có cả key chưa phát sinh đơn và key đã thu hồi. Drill-down theo đơn hiển thị dòng trừ ví và hoàn ví dùng để tính tiền của shop.
2. User nạp `200000.0000` và mua hàng `80000.0000`. Admin thấy khoản nạp xác nhận `200000.0000` ở cấp user và doanh thu thuần của đơn `80000.0000` ở cấp key. Số dư còn `120000.0000` nếu không có giao dịch khác.
3. Nạp còn chờ, điều chỉnh số dư và ví thưởng không được tính thành tiền ngân hàng đã nhận. Admin xem báo cáo và metadata key. Secret, payload giao hàng và dữ liệu bán lẻ riêng của user nằm ngoài báo cáo này.

## Yêu cầu chức năng

| ID | Yêu cầu |
| --- | --- |
| FR-001 | USER hoạt động tự quản lý key bằng phiên đăng nhập. Tối đa 5 key đang hoạt động và 5 lần tạo thành công mỗi giờ trên toàn hệ thống theo account, cấu hình được. |
| FR-002 | Key gắn với account, dùng riêng cho backend của đối tác qua HTTPS, chỉ hiển thị nguyên văn một lần. Backend kiểm tra trạng thái key, account và quyền theo endpoint. Thu hồi giữ lại lịch sử gắn đơn. |
| FR-003 | API có danh sách hàng TikTok đang bán với metadata công khai, giá nhập và mã đơn vị kho. Bản đầu mua một tài khoản cụ thể mỗi đơn, giá nhập dùng giá variant hiện hành do shop thiết lập. |
| FR-004 | Checkout API dùng ví của account. Lưu nguồn key, mã tham chiếu đối tác và snapshot đơn. Đơn, kho, ledger và idempotency cùng commit hoặc rollback. |
| FR-005 | Tra đơn, giao hàng và đồng bộ bán lẻ giới hạn theo account và scope. Khi đổi key, quyền của key mới quyết định khả năng truy cập đơn API cũ của cùng account. |
| FR-006 | Số bán lẻ do đối tác báo cáo theo từng đơn. Báo cáo chỉ tính chênh lệch trên các đơn đã có bản ghi bán lẻ và hiển thị số đơn thiếu dữ liệu. |
| FR-007 | Báo cáo admin lấy doanh thu theo đơn/key từ ledger. Khoản nạp xác nhận là chỉ số cấp user. Admin có quyền đọc ở tính năng này. |
| FR-008 | Dashboard user có mục key, đơn và doanh số, ví/nạp tiền và hướng dẫn tích hợp. Dashboard admin có bảng user/key, đơn và đối soát tiền kèm bộ lọc. |
| FR-009 | Hợp đồng theo `/api/v1`, DTO và lỗi nhất quán. API có tài liệu về scope, retry, trạng thái kho/tiền và cách giữ key trên backend. |
| FR-010 | Lớp xác thực, gắn nguồn và báo cáo tái sử dụng được cho dịch vụ khác. Buff tương tác vẫn theo API hiện hành cho đến khi có hợp đồng riêng về báo giá, thanh toán và hoàn tiền. |

## Thực thể chính

- **API key** gắn với `Account`, có quyền và vòng đời riêng.
- **Order** và **OrderItem** ghi nhận tài khoản xuất kho, giá nhập và key tạo đơn. **WalletTransaction** ghi trừ/hoàn ví theo order. **PaymentTransaction** và sự kiện SePay xác nhận khoản nạp.
- **Dữ liệu bán lẻ** là bản ghi theo order do hệ thống đối tác gửi, có revision riêng cho lần cập nhật.
- [Mô hình và công thức báo cáo](data-model.md) định nghĩa quan hệ, mốc thời gian và nguồn số liệu.

## Tiêu chí nghiệm thu

- SC-001. Create/list/revoke chạy đúng với hai user và một admin. Sau revoke, request mới qua key cũ bị chặn và lịch sử đơn còn nguyên.
- SC-002. Hai request đồng thời tranh một món chỉ có một debit và một đơn thành công. Retry sau mất response và đổi key vẫn trả cùng order ID.
- SC-003. Test nạp 200.000, mua 80.000, bán 100.000 cho ra đúng các số ở US3/US4. Khi thiếu dữ liệu bán lẻ, chênh lệch trả `null` nếu toàn bộ đơn trong kỳ chưa được đồng bộ.
- SC-004. Test hoàn một phần, hoàn toàn phần, khách trả hàng và đồng bộ lặp trùng đều cho báo cáo đúng. Checkout, report, audit và idempotency không lưu hoặc lộ payload trái quyền.
- SC-005. Một user thử tích hợp đi được từ đăng nhập, nạp ví, cấp key, mua và nhận hàng đến xem số liệu trong môi trường kiểm thử.

## Giả định cho bản đầu

- Ví trả trước là mô hình đề xuất. Giá nhập ban đầu lấy từ giá variant, chưa có bảng giá sỉ theo cấp. Mỗi đơn API chứa một tài khoản TikTok để xác định đúng món và đơn bán lẻ tương ứng.
- Đối tác thu tiền, hoàn tiền cho khách của mình và giữ chênh lệch ở hệ thống của họ. Chênh lệch trên dashboard là số gộp theo dữ liệu họ gửi, trước phí cổng thanh toán và chi phí vận hành. MMO Shopping không trả hoa hồng hoặc giữ số dư lợi nhuận cho đối tác.
- Quota đề xuất giữ được ít key hoạt động. Khi đã chạm giới hạn, user thu hồi một key để giải phóng slot trước khi cấp key tiếp theo.
