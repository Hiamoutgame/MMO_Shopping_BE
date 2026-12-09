# Mô hình dữ liệu và công thức báo cáo

## Quan hệ và ràng buộc

| Nơi lưu | Dữ liệu | Ràng buộc |
| --- | --- | --- |
| `api_keys` | `id`, `account_id`, `name`, `prefix`, `secret_hash`, `scopes`, `created_at`, `revoked_at`, `last_used_at` | FK account. Unique index hash. Index cho danh sách và quota theo account. `revoked_at` xác định trạng thái. Giữ metadata key gắn đơn, tránh cascade qua lịch sử. |
| `orders` | `account_id` đã có. Thêm `api_key_id`, `external_order_ref` và dùng cột `paid_at` hiện có cho đơn API mới. | Có key và mã tham chiếu thì đủ cả hai trường. FK `(api_key_id, account_id)` tới key có cùng owner. Unique index có điều kiện cho `(account_id, external_order_ref)` của đơn API. Đơn API là đơn có `api_key_id`; đơn cũ giữ null. Index theo `paid_at` với account hoặc key cho báo cáo. |
| `order_items` / `inventory_items` | Snapshot sản phẩm, giá, bảo hành; liên kết inventory đã bán tới dòng đơn. | Một dòng đơn API, số lượng 1, khớp inventory được chọn. Giữ snapshot và mốc thanh toán qua hoàn tiền. |
| `wallet_transactions` | `order_id` cho trừ/hoàn ví. `payment_transaction_id` cho nạp. | Dùng ledger hiện có. Khóa ví, khóa kho và ràng buộc duy nhất trong transaction. Tổng hợp debit và refund theo từng order trước khi nối sang báo cáo. |
| `idempotency_records` | Dùng scope riêng theo account cho checkout API, fingerprint từ body chuẩn hóa và tham chiếu order. | Dùng namespace riêng so với web checkout. Phân giải cả retry song song và retry sau đổi key. Chỉ lưu tham chiếu và kết quả metadata an toàn. |
| `partner_retail_sales` | `order_id`, `revision`, `retail_received`, `retail_refunded`, `retail_status`, `updated_at` | PK/FK order. Một snapshot mới nhất, phiên bản tăng dần. Kiểm tra số tiền không âm, hoàn không vượt đã thu. Dùng decimal `numeric(19,4)` và `VND`. |

`retail_status` gồm `OPEN` khi chưa hoàn tất, `SOLD` khi đã thu tiền và giao, `RETURNED` khi giao dịch bán lẻ đã bị trả/hủy sau khi giao. `SOLD` yêu cầu số thu sau hoàn dương. Hoàn một phần giữ `SOLD` nếu khách vẫn giữ tài khoản. `RETURNED` loại đơn khỏi số đã bán hiện hành, còn số tiền lấy từ snapshot thực tế. Khi chưa từng đồng bộ, cả trạng thái và tiền bán lẻ đều thiếu dữ liệu.

## Tiền và số lượng

Các kỳ đơn API dùng `orders.paid_at` theo khoảng `[from, to)`. Dashboard trình bày theo múi giờ Việt Nam, API nhận và trả mốc ISO 8601 có offset. Báo cáo lấy số liệu hoàn và bán lẻ mới nhất tại thời điểm truy vấn cho các order trong kỳ. Cùng một kỳ có thể thay đổi khi có khoản hoàn hoặc đồng bộ sau đó.

| Chỉ số | Định nghĩa |
| --- | --- |
| Tài khoản shop đã xuất kho | Đếm đơn API đã thanh toán, đã gán đúng một inventory item SOLD và sẵn sàng cho đối tác lấy payload. Vẫn giữ số xuất kho lịch sử nếu phát sinh hoàn. |
| Tài khoản đã bán cho khách | Đếm đơn có dữ liệu bán lẻ ở trạng thái `SOLD`. Nguồn do đối tác báo cáo. Trả `null` khi chưa có bản ghi bán lẻ trong tập đơn được lọc. |
| Tiền shop ghi nhận từ ví | Tổng debit `ORDER_PAYMENT` đã hoàn tất trừ tổng credit `REFUND` đã hoàn tất, theo `order_id`. Hiển thị gross, refund và net. |
| Tiền nạp đã xác nhận | Tổng `PaymentTransaction` loại `DEPOSIT`, provider `SEPAY`, trạng thái `SUCCEEDED`. Giao dịch cần có sự kiện tiền vào đã `PROCESSED` hoặc `RESOLVED` và ledger credit `DEPOSIT` đã hoàn tất, cùng số tiền thực nhận. Đếm một lần mỗi payment ID. Lọc theo `PaymentTransaction.completedAt`. Khi lọc key, dashboard vẫn gắn nhãn số nạp toàn account và không cộng lặp trên dòng key. |
| Tiền bán lẻ thuần | Tổng `retail_received - retail_refunded` của đơn có đồng bộ. Trả `null` khi chưa có dữ liệu bán lẻ. |
| Chênh lệch gộp đối tác | Tổng từng đơn đã đồng bộ của `tiền bán lẻ thuần - tiền shop ghi nhận từ ví`, có thể âm. Chi phí đơn thiếu dữ liệu vẫn xuất hiện ở tổng chi phí nhập và được loại khỏi phép tính chênh lệch. |
| Độ phủ bán lẻ | Số đơn đã đồng bộ trên tổng số đơn shop đã giao trong kỳ. |

Khi thiếu ledger hoặc tổng ledger lệch với snapshot đơn, báo cáo giữ số đã ghi ledger và đánh dấu `reconciliationStatus` cần xem lại. Kiểm tra cả debit gốc và refund. Khoản nạp có thể dùng cho đơn web, đơn API hoặc chưa chi. Số dư ví còn chịu ảnh hưởng bởi hoàn tiền, thưởng và điều chỉnh. Báo cáo doanh thu theo key và tiền nạp theo user trả lời hai câu hỏi khác nhau về cùng luồng tiền.

### Ví dụ đối soát

| Sự kiện | Dashboard user | Dashboard admin |
| --- | --- | --- |
| Nạp ví 200.000 VND đã khớp SePay | Ví 200.000 | User đã nạp 200.000 |
| Key “Web A” mua đúng một tài khoản 80.000 | Ví 120.000, đã nhập 1, bán lẻ chưa có dữ liệu | Key “Web A” giao 1, doanh thu thuần 80.000 |
| Đối tác báo đã giao, thu 100.000 | Đã bán 1, thuần bán lẻ 100.000, chênh lệch 20.000 | Doanh thu key vẫn 80.000 |
| Shop hoàn 10.000 về ví, đối tác hoàn 15.000 cho khách và khách giữ hàng | Ví 130.000, đã bán 1, thuần bán lẻ 85.000, giá nhập thuần 70.000, chênh lệch 15.000 | Key “Web A” gross 80.000, hoàn 10.000, net 70.000. Nạp vẫn 200.000 |

### Mở rộng dịch vụ

API key xác định account và quyền gọi. Key tạo đơn là nguồn gắn doanh thu. Snapshot và ledger của từng dịch vụ quyết định thời điểm ghi nhận tiền. Khi mở Buff tương tác, cần scope riêng, loại đối tượng giao hàng và tiêu chí hoàn tiền riêng. Khi đó có thể dùng cùng giao diện quản lý key và bổ sung báo cáo theo dịch vụ từ nguồn dữ liệu tương ứng.
