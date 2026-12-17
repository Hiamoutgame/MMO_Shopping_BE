# Trang quản trị (admin panel) toàn quyền

Scope: Internal

Cập nhật ngày **05/12/2026** theo yêu cầu của giảng viên: xây trang quản trị đủ quyền điều khiển, lấy trang
`yetistore1st` làm mẫu. Bản khảo sát chi tiết nằm ở
[research/admin-panel-yetistore1st-2026-12-05.md](../research/admin-panel-yetistore1st-2026-12-05.md). Đặc tả
tính năng nằm ở [specs/005-admin-panel/spec.md](../../specs/005-admin-panel/spec.md).

## Current Implementation

Các điểm dưới đây dựa trên mã nguồn trong workspace (đối chiếu ngày 05/12/2026).

- Catalog admin đã có CRUD danh mục và sản phẩm (Kho); biến thể đã bị bỏ theo spec 008. [Controller](../../src/modules/catalog/controllers/admin-catalog.controller.ts).
- Kho: liệt kê, xem, tạo, sửa từng item (`v1/admin/inventory-items`), payload được mã hoá. Chưa có thao tác hàng loạt hay xuất file. [Controller kho](../../src/modules/inventory/controllers/admin-inventory.controller.ts).
- Đơn, hoàn tiền, voucher: `orders`, `orders/:id/status`, `orders/:id/refund`, `vouchers`. [Controller commerce](../../src/modules/commerce/controllers/commerce.controller.ts).
- Tài chính: `payment-transactions`, `wallet-ledgers`, `wallets/reconciliation`, `payment-webhook-events`, `payments/sepay/sync`. Nạp tự động qua SePay đã có. [Controller finance](../../src/modules/finance/controllers/finance.controller.ts).
- Tài khoản: CRUD `v1/admin/accounts` và `v1/admin/roles` (chỉ `USER`/`ADMIN`). [Controller tài khoản](../../src/modules/identity/controllers/admin-account.controller.ts).
- Hệ thống: `dashboard/overview`, `reports/summary`, `audit-logs`. [Controller hệ thống](../../src/modules/system/controllers/admin-system.controller.ts). Có entity [SystemSetting](../../src/modules/system/entities/system-setting.entity.ts) và [AdminAuditLog](../../src/modules/system/entities/admin-audit-log.entity.ts) nhưng chưa có API cài đặt.
- Phiên đăng nhập lưu `ipAddress` và `userAgent` trong [AuthSession](../../src/modules/identity/entities/auth-session.entity.ts). Chưa có bảng nhật ký hoạt động người dùng.
- Chưa có: giá vốn và lợi nhuận, điều chỉnh số dư thủ công, block IP và chống brute force, khuyến mãi nạp, nạp thủ công, blog, affiliate, email campaign, tiền tệ/ngôn ngữ/giao diện. Chi tiết đối chiếu ở mục 3 của tài liệu khảo sát.

## Planned / Proposed

### Mục đích

Trang quản trị cho chủ shop (`ADMIN`) điều hành toàn bộ shop từ một nơi: theo dõi doanh thu và lợi nhuận, xử lý
tiền của khách, quản lý kho và đơn, cấu hình hệ thống, giữ an toàn cho tài khoản và tiền. Mô hình vẫn là shop một chủ
([single-owner-shop.md](single-owner-shop.md)).

### Vòng tiền cốt lõi

```mermaid
flowchart LR
  K[Khách] --> N[Nạp tiền: SePay tự động hoặc thủ công] --> SD[(Số dư ví)]
  KM[Khuyến mãi nạp] -.cộng thêm.-> SD
  SD -->|trừ tiền| DH[Đơn hàng]
  KHO[(Kho)] -->|giao hàng| DH
  AD[Admin] -->|hoàn tiền đơn| SD
  AD -->|cộng/trừ số dư + lý do| SD
  SD -.mỗi thay đổi.-> LG[(Wallet ledger)]
  AD -.mỗi thao tác.-> AU[(Audit log)]
```

Quy tắc chung của vòng tiền:

1. Mọi thay đổi số dư (nạp, thưởng khuyến mãi, mua, hoàn tiền, điều chỉnh tay) phải ghi **một dòng ledger** có số dư
   trước, số tiền thay đổi, số dư sau, loại và lý do.
2. Mọi thao tác ghi tiền dùng `Idempotency-Key` và chạy trong DB transaction với khoá dòng ví (xem
   [rule-business](../../specs/000-foundation/contracts/rule-business.md) BIZ-11, BIZ-14..16).
3. Số dư không bao giờ âm. Điều chỉnh trừ vượt số dư bị từ chối.
4. Mọi thao tác admin ghi tiền hoặc đổi cấu hình để lại audit log đã che secret.
5. Tiền thưởng khuyến mãi và hoa hồng là dòng ledger riêng, không gộp vào dòng nạp gốc.

### Nhóm tính năng

| Nhóm | Tính năng | Tham chiếu |
| --- | --- | --- |
| P1 lõi vận hành | Dashboard có lợi nhuận (cần giá vốn), 4 mốc hôm nay/tuần/tháng/toàn thời gian, đơn và nạp gần đây | US1 |
| P1 | Cộng/trừ số dư thủ công kèm lý do bắt buộc | US2 |
| P1 | Nhật ký hoạt động người dùng có IP, thiết bị, có lọc | US3 |
| P1 | API cài đặt hệ thống: SEO/liên hệ, bảo trì, cooldown mua, VAT, tự hoàn tiền khi lỗi tích hợp, banner thông báo, nội dung chính sách/FAQ, SMTP, bot Telegram | US4 |
| P1 | Quản lý thành viên nâng cao: số dư, tổng nạp, trạng thái, đăng xuất mọi phiên, reset 2FA nếu có | US5 |
| P2 | Nạp thủ công (khách tạo yêu cầu, admin duyệt/từ chối), bật/tắt từng phương thức nạp | US6 |
| P2 | Block IP và chống brute force | US7 |
| P2 | Khuyến mãi nạp theo mốc | US8 |
| P2 | Thao tác kho hàng loạt, xuất file, mua tối thiểu/tối đa, ưu tiên bán cũ/mới trước, xuất sản phẩm | US9 |
| P2 | Báo cáo bán chạy, trạng thái cron/job | US10 |
| P3 | Blog và chuyên mục blog | US11 |
| P3 | Affiliate (giới thiệu, hoa hồng nạp, rút hoa hồng) | US12 |
| P3 | Email campaign gửi qua hàng đợi | US13 |
| P3 | Ngôn ngữ, tiền tệ (chỉ hiển thị), giao diện thương hiệu | US14 |

### Quyết định đã chốt

- **Role giữ nguyên `USER`/`ADMIN`.** Không có STAFF, không có role tuỳ biến hay ma trận quyền như trang "Admin
  Role" của trang mẫu. Trang đó **cố ý loại khỏi phạm vi**. Spec 004 FR-003 giữ nguyên. Mọi API admin đều qua guard `ADMIN`.
- **Phạm vi gồm cả ba nhóm P1, P2, P3** như bảng trên.
- **Nạp tiền:** giữ SePay tự động và thêm nạp thủ công. Khách gửi yêu cầu (số tiền, ghi chú/ảnh chứng từ), admin
  duyệt hoặc từ chối kèm lý do. Duyệt thì cộng ví qua cùng đường ledger có idempotency. Admin cấu hình trang hướng dẫn nạp thủ
  công và bật/tắt từng phương thức.
- **Ví luôn là VND.** Tiền tệ khác chỉ để hiển thị.
- **Affiliate là chương trình riêng của shop**, tách hẳn khỏi giới thiệu Hoàn Phí 247 (cashback, spec 004 User Story 4):
  không dùng chung bảng, mã hay ledger với `CashbackConnection`.

### Ngoài phạm vi

| Hạng mục | Lý do |
| --- | --- |
| Panel CTV/cộng tác viên | Mâu thuẫn mô hình một chủ shop (spec 004, BIZ-01, BIZ-19) |
| Cổng thanh toán nước ngoài, crypto, thẻ cào, MoMo, Paypal, Perfect Money | Ngoài nhu cầu, thêm rủi ro tiền; SePay và nạp thủ công đã đủ |
| Addon theme, giấy phép theme, Landing Page | Chỉ liên quan theme của trang mẫu |
| Bot Telegram bán hàng (Telegram Shop) | Kênh bán khác, chưa có yêu cầu. Chỉ giữ bot Telegram để nhận thông báo cho admin |
| Tích hợp Google Ads, Google Analytics, ChatGPT | Không phải nghiệp vụ lõi; thêm secret và phụ thuộc ngoài |
| Đăng nhập thay người dùng (login-as-user) | **Bị từ chối** vì rủi ro bảo mật: vượt quyền sở hữu dữ liệu (BIZ-05), khó phân định hành động của ai |
| Admin Role / ma trận quyền | Đã chốt chỉ `USER`/`ADMIN` |
| Check live tài khoản qua dịch vụ bên thứ ba | Chưa quyết, để mở (xem câu hỏi mở) |

### Câu hỏi còn mở

1. ~~**Giá vốn lưu ở đâu**~~ **Đã chốt:** giá vốn lưu trên từng tài khoản (inventory item), theo spec 005 và spec 008 (đã bỏ biến thể, chốt 17/12/2026). Giá vốn vẫn được chụp snapshot vào dòng đơn lúc mua để lợi nhuận không đổi khi sửa giá vốn sau.
2. **Đơn đã hoàn tiền có tính vào doanh thu và lợi nhuận không?** Đề xuất: không tính (trừ cả doanh thu lẫn giá vốn).
3. **Mốc "tuần" và "tháng"** tính theo múi giờ nào và tuần bắt đầu thứ mấy? Đề xuất: `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai.
4. **Hoa hồng affiliate:** tính trên tiền nạp gốc hay gồm cả thưởng khuyến mãi? Có hạn chế tự giới thiệu chính mình không?
5. **Khuyến mãi nạp áp dụng cho nạp thủ công không**, và khi nhiều mốc cùng thoả thì lấy mốc cao nhất hay cộng dồn? Đề xuất: lấy mốc cao nhất.
6. **Reset 2FA:** hiện BE có 2FA chưa? Nếu chưa thì bỏ hạng mục này.
7. **Check live tài khoản bên thứ ba:** có làm không, dịch vụ nào, chi phí và rủi ro lộ dữ liệu.
8. **Thời hạn lưu nhật ký hoạt động** và chính sách dọn dẹp (trang mẫu cho "dọn dẹp" tay).
9. **Xuất file kho:** có cho xuất payload thật không, hay chỉ xuất thông tin che? Đề xuất: cho xuất payload thật nhưng ghi audit và yêu cầu xác nhận lại mật khẩu admin.
