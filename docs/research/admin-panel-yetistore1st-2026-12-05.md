# Khảo sát trang admin tham khảo: yetistore1st

Scope: Internal

Ngày khảo sát: **05/12/2026**. Nguồn: [References.md](../note/References.md). Khảo sát ở chế độ chỉ đọc
(chỉ mở trang, không lưu, không xoá). Tài liệu ghi lại **menu, cột bảng, trường form và thao tác** của từng
trang, không chép dữ liệu người dùng. Đây là bản ghi tham chiếu, các quyết định nằm ở
[business/admin-panel.md](../business/admin-panel.md).

Trang tham khảo chạy một theme shop bán tài khoản MMO (nền PHP, `?module=admin&action=<trang>`).

## 1. Vòng tiền cốt lõi

```mermaid
flowchart LR
  K[Khách] --> N[Nạp tiền] --> SD[(Số dư ví)]
  SD -->|trừ tiền| DH[Đơn hàng]
  KHO[(Kho: tài khoản đang bán)] -->|lấy N tài khoản| DH
  DH --> DB[(Tài khoản đã bán)]
  AD[Admin] -->|hoàn tiền đơn| SD
  AD -->|cộng/trừ số dư + lý do| SD
  SD -.mỗi thay đổi.-> LOG[(Biến động số dư)]
  NCC[API nhà cung cấp] -->|nhập hàng| KHO
```

Mỗi thay đổi số dư ghi một dòng gồm số dư trước, số tiền thay đổi, số dư sau và lý do.

## 2. Menu và chức năng từng trang

### 2.1 Dashboard (`home`)

- Bốn khối thống kê: **Toàn thời gian / Tháng / Tuần này / Hôm nay**, mỗi khối có Thành viên, Đơn hàng,
  Doanh thu, **Lợi nhuận** (doanh thu trừ giá vốn).
- Biểu đồ "Thống kê đơn hàng tháng", "Thống kê nạp tiền tháng".
- Danh sách "Đơn hàng gần đây", "Nạp tiền gần đây".
- Thông báo hệ thống / giấy phép (riêng của theme, không áp dụng).

### 2.2 Lịch sử

| Trang | Cột bảng | Thao tác |
| --- | --- | --- |
| Nhật ký hoạt động (`logs`) | #, Username, Hành động, Thời gian, Địa chỉ IP, Thiết bị | Lọc theo ngày, tìm kiếm, dọn dẹp nhật ký |
| Biến động số dư (`transactions`) | #, Username, Số dư trước, Số dư thay đổi, Số dư hiện tại, Thời gian, Lý do | Lọc, dọn dẹp |
| Lịch sử ngân hàng (`log-auto-bank`) | Thời gian, Ngân hàng, Số tiền nạp, Mã giao dịch, Nội dung chuyển khoản, Type | Lọc, dọn dẹp |
| Telegram Logs | Username Telegram, Command, Params, Type, Time | Bot quản lý hệ thống qua Telegram |
| Email Queue | Người nhận, Tiêu đề, Nội dung, Trạng thái, Lần thử, Thời gian tạo, Thời gian gửi | Dọn dẹp |
| Telegram Queue | Chat ID, Nội dung, Trạng thái, Lần thử, Lỗi, Thời gian tạo, Thời gian gửi | Dọn dẹp |

### 2.3 Tự động hoá và bảo mật

- **Automations**: Tên công việc, Loại công việc, Chi tiết, Thao tác. Thêm/xoá task.
- **Block IP**: Địa chỉ IP, Attempts, Banned, Lý do, Thời gian. Thêm IP, xoá nhiều IP.

### 2.4 Sản phẩm và kho

- **Chuyên mục** (`categories`): cây cha/con, tab "Mồ côi" (chuyên mục con mất cha). Trường: Ưu tiên, Tên,
  Slug, Icon, Trạng thái, Description SEO. Thao tác: thêm con, sửa, xoá, ẩn/hiện, đổi parent, gán hàng loạt.
- **Tất cả sản phẩm** (`products`): cột Ưu tiên, Sản phẩm, Chuyên mục, Trạng thái, Giá bán, Tồn kho, Chi tiết,
  Seller, Thời gian. Lọc theo tên, mã kho, trạng thái, chuyên mục, nhà cung cấp API, tồn kho; sắp xếp theo tồn,
  giá, ưu tiên. Thao tác: cập nhật nhanh, xoá, **xuất sản phẩm**.
- **Form sản phẩm** (`product-add`/`product-edit`): Số thứ tự, Tên, Slug, Giá bán mặc định, Giảm giá,
  **Giá vốn**, **Mua tối thiểu / tối đa**, Số lượng đã bán (hiển thị), **Check live tài khoản**, Quốc gia,
  Mô tả ngắn, Mô tả chi tiết (có "Tạo bằng AI"), **Lưu ý khi xem đơn hàng**, **Dòng đầu tệp .txt giao hàng**,
  Ảnh, Trạng thái, Chuyên mục, Mã sản phẩm (mã kho), **Tài khoản nào trong kho được ưu tiên bán trước**,
  Cho phép kết nối API, Tạm ẩn. Tab "Thêm khuyến mãi" (giá theo số lượng).
- **Kết nối API** (`product-api`): danh sách website nhà cung cấp, Số dư tại nhà cung cấp, Thống kê, Trạng thái.
- **Đơn hàng** (`product-orders`): cột Bên mua, Đơn hàng, Thanh toán, Sản phẩm, Thời gian. Lọc theo user, mã đơn,
  UID, account, mã đơn API, nhà cung cấp. Thao tác: **hoàn tiền**, thao tác nhanh hàng loạt, top bán chạy, dọn dẹp.
- **Tài khoản đã bán** (`product-sold`): UID, Tài khoản, Mã đơn, Kho hàng, Seller, Thời gian, Check live gần nhất.
  Xuất .txt, copy, copy UID, xoá nhiều.
- **Tài khoản trong kho** (`product-warehouse`): UID, Tài khoản, Kho hàng, Seller, Thời gian, Check live gần nhất.
  Xuất toàn bộ, **tải/xoá toàn bộ tài khoản die**, tuỳ chỉnh xuất, **đổi kho hàng**, xoá nhiều.

### 2.5 CTV Panel (addon trả phí)

Thống kê CTV, đơn rút tiền CTV, sản phẩm chờ duyệt (duyệt/xoá hàng loạt), cấu hình. Đây là mô hình nhiều người
bán. Không áp dụng vì dự án đã chốt mô hình một chủ shop (spec 004).

### 2.6 Thành viên và quyền

- **Danh sách** (`users`): Username, Email, **Số dư khả dụng**, **Tổng nạp**, **Chiết khấu**, Admin, Trạng thái,
  Hoạt động, **utm_source**, Thời gian. Thao tác: xuất thành viên, thống kê utm_source, reset tổng nạp,
  **đăng xuất tất cả**, đổi API key toàn bộ, thêm, sửa, xoá, đổi trạng thái hàng loạt.
- **Sửa thành viên** (`user-edit`): **Cộng số dư / Trừ số dư** (Loại ví, Số tiền, Lý do); thông tin cơ bản
  (username, email, phone, người giới thiệu, chiết khấu %, % hoa hồng affiliate); bảo mật (token, API key,
  mật khẩu mới, Google 2FA reset, xác minh OTP); quyền hạn (Admin Role, CTV status, trạng thái tài khoản);
  thông tin xuất hoá đơn VAT (cá nhân/doanh nghiệp); thông tin hệ thống (IP, thiết bị, ngày đăng ký, đăng nhập
  gần nhất); nhật ký hoạt động và biến động số dư gần nhất của user đó.
- **Admin Role** (`roles`, `role-edit`): role tuỳ biến với khoảng 60 quyền dạng `view_*`/`edit_*` nhóm theo
  Dashboard, Logs, Security, Automation, User, Role, Payment, Affiliate, Email Campaigns, Coupon, Promotion, Blog,
  Product, CTV, Menu, Language, Currency, Setting. Có quyền `login_user` (đăng nhập vào tài khoản thành viên).

### 2.7 Nạp tiền

Mỗi cổng có một trang gồm: **thống kê nạp tháng**, **lịch sử nạp** (Username, Số tiền nạp, Thực nhận, Mã giao
dịch, Nội dung/Trạng thái, thời gian) và **form cấu hình** (Trạng thái bật/tắt, thông tin tài khoản nhận, token
API, prefix nội dung, phí, tỉ giá, nạp tối thiểu/tối đa, ghi chú hiển thị cho khách).

Các cổng: Ngân hàng (tự động), thẻ cào, Crypto USDT, MoMo, THESIEURE, Paypal, Perfect Money và khoảng 12 cổng
nước ngoài (addon). **Manual Payment**: admin tạo các trang hướng dẫn nạp thủ công (Title, Icon, Trạng thái).

### 2.8 Marketing

- **Affiliate**: danh sách link (click, số đăng ký, tổng hoa hồng, hoa hồng hiện tại), nhật ký hoa hồng (trước,
  thay đổi, sau, lý do), đơn rút hoa hồng (số tiền, tài khoản nhận, trạng thái, lý do), cấu hình (bật/tắt,
  % hoa hồng nạp tiền, rút tối thiểu, phương thức rút, Chat ID Telegram nhận thông báo).
- **Email Campaigns**: Tên chiến dịch, Tiêu đề mail, Trạng thái, Tiến trình, Thời gian.
- **Mã giảm giá**: Mã, Sản phẩm áp dụng, Số lượng, Đã dùng, Giảm, Thời gian.
- **Khuyến mãi nạp tiền** (`promotions`): các mốc "Số tiền nạp tối thiểu" và "Khuyến mãi thêm".

### 2.9 Nội dung

- **Bài viết**: tiêu đề, slug, ảnh nổi bật, chuyên mục, nội dung, trạng thái, lượt xem; chuyên mục bài viết.
- **Ngôn ngữ**, **Tiền tệ** (Name, Code, Giá so với VND, Default, Status).
- **Giao diện**: Logo light/dark, Favicon, ảnh mặc định, banner, avatar.

### 2.10 Cài đặt (13 tab)

- **Cài đặt chung**: SEO (title, description, keywords), liên hệ (email, hotline, địa chỉ, fanpage), màu và font,
  **trạng thái website (bảo trì)**, debug, bật/tắt menu, **thời gian mua hàng cách nhau**, **thuế VAT**,
  **tự động hoàn tiền khi lỗi API**, lock rows khi mua, thông báo (popup, trang chủ, trang đơn hàng),
  chính sách khi đăng ký, nội dung trang liên hệ/chính sách/FAQ, script header/footer.
- **Kết nối**: SMTP, bot Telegram (token, chat ID), Google Analytics, Google Ads, đăng nhập Google, ChatGPT,
  dịch vụ check live (Gmail, Hotmail, Instagram, TikTok).
- **Telegram Template / Mail Template**: nội dung thông báo theo sự kiện.
- **Bảo mật**: khoá IP khi sai mật khẩu / API key / 2FA / OTP / tạo hoá đơn nạp / quên mật khẩu quá nhiều lần
  trong 15 phút; khoá tài khoản khi sai mật khẩu nhiều lần; khoá IP truy cập trái phép admin; admin chỉ đăng nhập
  từ 1 IP / 1 thiết bị; giới hạn số tài khoản đăng ký trên 1 IP; thời gian lưu đăng nhập; mã bí mật cron;
  Captcha (loại, site key, secret key, module áp dụng).
- **Hiển thị sản phẩm, Giao dịch gần đây, Widget**: tuỳ chỉnh hiển thị phía khách.
- **Cron Jobs**: danh sách cron (chung, bank, MoMo, automation, email queue, telegram queue, check live), đường dẫn,
  chu kỳ khuyến nghị, **lần chạy cuối**.
- **Bảng xếp hạng**: bật widget, khoảng thời gian (ngày/tuần/tháng/toàn bộ), Top N; cột Username, Số đơn,
  Tổng chi tiêu.
- **Addons, Telegram Shop, Landing Page**: chức năng bán kèm của theme, không áp dụng.

## 3. Đối chiếu nhanh với BE (05/12/2026)

| Nhóm | Endpoint admin đã có |
| --- | --- |
| Catalog | `v1/admin/categories`, `products`, `products/:id/variants`, `variants/:id` (CRUD) |
| Kho | `v1/admin/inventory-items` (list, get, create, patch) |
| Đơn và voucher | `v1/admin/orders`, `orders/:id/status`, `orders/:id/refund`, `vouchers` (CRUD) |
| Tài chính | `payment-transactions`, `wallet-ledgers`, `wallets/reconciliation`, `payment-webhook-events`, `payments/sepay/sync` |
| Tài khoản | `v1/admin/accounts` (CRUD), `v1/admin/roles` (chỉ `USER`/`ADMIN`) |
| Hệ thống | `dashboard/overview`, `reports/summary`, `audit-logs` |

Chưa có: điều chỉnh số dư thủ công, log hoạt động người dùng có IP/thiết bị, API cài đặt hệ thống, block IP và
chống brute force, khuyến mãi nạp, nạp thủ công, thao tác kho hàng loạt/xuất file, giá vốn và lợi nhuận, blog,
affiliate, email campaign, ngôn ngữ, tiền tệ, giao diện.
