# Kế hoạch triển khai API bán lại cho USER

**Ngày** 09/12/2026  
**Đặc tả** [spec.md](spec.md)  
**Trạng thái** Đề xuất, đối chiếu với working tree `feature/direct-payment`

## Tóm tắt

Cấp API key cho account USER đã đăng nhập, dùng API đối tác để mua tài khoản TikTok bằng ví và gắn nguồn key vào đơn. User xem tiền nhập và số bán lẻ đã đồng bộ. Admin đối chiếu đơn, khoản trừ/hoàn ví và giao dịch nạp đã được ngân hàng xác nhận.

## Bối cảnh kỹ thuật

NestJS, TypeORM, PostgreSQL và TypeScript ở backend. Frontend React hiện có trang Ví và Admin Dashboard. Các API dưới `/api/v1` dùng envelope chung, danh sách phân trang và VND dạng decimal string. Redis có thể phục vụ rate limiting. Tra cứu key v1 đọc PostgreSQL primary ở mỗi request.

| Hành vi tìm thấy trong mã | Phần việc cho API đối tác |
| --- | --- |
| `JwtAuthGuard` bảo vệ checkout cá nhân và `RolesGuard` bảo vệ controller admin. Module `integration` dùng credentials cấu hình để gọi tool ngoài. [CommerceController](../../src/modules/commerce/controllers/commerce.controller.ts), [IntegrationService](../../src/modules/integration/services/integration.service.ts) | Thêm API key vào identity với guard chỉ gắn trên controller đối tác. JWT quản lý key và dashboard. |
| `CommerceService.checkout` lấy giỏ, tính giá, reserve/sell, trừ ví và hoàn tất đơn trong transaction. `reserveForOrderItem` lấy món AVAILABLE theo variant và thứ tự tạo. [CommerceService](../../src/modules/commerce/services/commerce.service.ts), [InventoryService](../../src/modules/inventory/services/inventory.service.ts) | Tạo entry point mua một inventory ID, dùng logic chung cho tiền, snapshot và chuyển trạng thái kho. Luồng đối tác độc lập với giỏ web và không dọn giỏ. |
| `InventoryItem` đã khai báo ảnh preview và metadata công khai. `CatalogController` có list/detail sản phẩm, còn list từng món cho người mua chưa có trong controller. [InventoryItem](../../src/modules/inventory/entities/inventory-item.entity.ts), [CatalogController](../../src/modules/catalog/controllers/catalog.controller.ts) | Thêm API list inventory với DTO allowlist và dùng chung tiêu chí giá và khả dụng với checkout. |
| `DepositService` ghi nhận tiền SePay thực nhận và credit ví. `FinanceService` có debit/refund theo order và đối soát ví. [DepositService](../../src/modules/finance/services/deposit.service.ts), [FinanceService](../../src/modules/finance/services/finance.service.ts) | Dùng lại nạp ví, debit, refund và dữ liệu đối soát. Checkout trực tiếp SePay của web phục vụ luồng riêng theo [spec 002](../002-shopping-commerce-finance/DIRECT_PAYMENT_FEATURE.md). |
| `serializeOrder` chỉ bàn giao cho owner có order đã thanh toán ở trạng thái phù hợp. Checkout hiện ghi response có thể chứa delivery vào idempotency record. `IdempotencyService.begin` tra `scope/key`, chưa có thao tác claim bằng upsert. `Order.idempotencyKey` hiện unique toàn bảng. [CommerceService](../../src/modules/commerce/services/commerce.service.ts), [IdempotencyService](../../src/modules/system/services/idempotency.service.ts), [Order](../../src/modules/commerce/entities/order.entity.ts) | Scope theo account cho checkout API. Claim atomic bằng `INSERT ... ON CONFLICT DO NOTHING` rồi đọc row trong một statement sau khi conflict dưới `READ COMMITTED`. Giữ tham chiếu order và metadata trong replay. Để null `orders.idempotency_key` cho đơn B2B, nơi idempotency đã do bản ghi riêng đảm nhiệm. |
| Admin có dashboard tổng và báo cáo. FE có trang Ví và Admin Dashboard. [AdminSystemController](../../src/modules/system/controllers/admin-system.controller.ts), [SystemQueryService](../../src/modules/system/services/system-query.service.ts) | Thêm mục Đối tác API và trang Tích hợp API. Đối chiếu với [spec admin 005](../005-admin-panel/spec.md) để tránh gộp doanh thu shop theo key vào lợi nhuận bán lẻ của user. |

## Đối chiếu hiến pháp

| Mục | Thiết kế và kiểm tra cần chạy khi triển khai |
| --- | --- |
| I, quyền | USER hoạt động và quyền sở hữu, ADMIN chỉ đọc báo cáo. API key không có quyền ở các controller phiên, admin, nạp ví hoặc refund. |
| II, tiền và hàng | Một transaction cho checkout và khóa kho chính xác. Reuse ledger, idempotency và snapshot giá/bảo hành. Không gọi dịch vụ ngoài trong transaction. |
| III, dữ liệu nhạy cảm | Băm key ngẫu nhiên, redaction header `X-API-Key`, che response cấp key và giao hàng trong toàn bộ logger/APM. Payload chỉ ở đường dẫn giao hàng hợp lệ của owner. |
| IV, migration | Thêm schema tương thích dữ liệu trước B2B, giữ FK và lịch sử đã thu hồi. Review, chạy migration up/down/up với PostgreSQL test. |
| V, module | Identity quản lý key, Commerce điều phối mua, Inventory quản lý kho, Finance quản lý ledger, System/đọc báo cáo dùng truy vấn read-only. Kiểm tra import một chiều. |
| VI, API | Hợp đồng từng endpoint theo mẫu 10 mục trong [contracts](contracts/README.md). Giữ format response, tiền và phân trang. |
| VII, bằng chứng | Chạy test ở phần nghiệm thu trước khi cung cấp endpoint live. Phần trên chỉ ghi hành vi đọc từ source. |

## Thiết kế backend

1. Sinh 32 byte ngẫu nhiên, mã hóa base64url với prefix theo môi trường, ví dụ `mmo_live_`. Lưu SHA-256 có unique index cùng prefix rút gọn đủ để nhận diện. Trả secret trong response tạo key, `Cache-Control: no-store`. Dashboard giữ secret trong modal cho đến khi đóng. Nếu response mất sau khi tạo, user tra danh sách, thu hồi key chưa sao chép rồi cấp lại. Khoá dòng account khi tạo để kiểm quota active và đếm số lần tạo thành công trong cửa sổ một giờ, gồm cả key đã thu hồi.
2. Guard chấp nhận duy nhất một header `X-API-Key`. Băm và tra key cùng trạng thái account trên primary. Lấy `accountId`, `apiKeyId` và scopes từ DB. Áp rate limit chia sẻ giữa instance theo key/account và giới hạn IP cho request chưa xác thực. `lastUsedAt` cập nhật có tiết lưu theo phút và chỉ để hiển thị. Khoá hoặc revoke có hiệu lực với request bắt đầu xác thực sau commit. Request đã qua guard có thể đang xử lý. Với checkout và ghi bán lẻ, kiểm tra lại account và key trong transaction, khóa cùng thứ tự account → key trước thay đổi nghiệp vụ để serialize với revoke hoặc khóa account.
3. Cấu hình triển khai chỉ định các variant TikTok AUTO được mở cho đối tác trong môi trường thí điểm. Dùng cùng tiêu chí cho list và checkout, gồm product/variant đang bán, giá variant dương và inventory AVAILABLE. Khoá dữ liệu giá và tồn kho đến khi commit. Mua đúng ID, ghi order và order item, trừ ví, ghi liên kết key, cập nhật kho thành SOLD và hoàn tất idempotency. Set `paymentMethod=WALLET`, `paidAt` và `deliveredAt` cùng mốc hoàn tất. `deliveredAt` đánh dấu hàng đã xuất kho và payload sẵn sàng để lấy. Dùng trạng thái đơn chính thức của Commerce nhất quán cho cả checkout, đọc và refund.
4. Trả metadata checkout gồm mã đơn và số tiền đã trừ. Giao payload qua endpoint tách riêng, sau commit và sau mỗi lần xác thực lại ownership, scope và trạng thái hiện hành. Chỉ cho đơn đã thanh toán và đã giao, bao gồm đơn hoàn một phần còn đủ điều kiện theo chính sách Commerce. Hoàn toàn phần chặn các lần đọc payload tiếp theo. Payload đã phát cho đối tác được xử lý theo quy trình bàn giao hiện hữu.
5. Tách cấu hình API key theo môi trường. Đưa public OpenAPI/quickstart lên đường dẫn tài liệu dành cho đối tác và xuất bản endpoint có HTTPS. Thử nghiệm trên staging với ví và hàng mẫu. Sau khi nghiệm thu, mở cấu hình production và theo dõi lỗi checkout, reconciliation mismatch, sự kiện revoke và rate limit.

Tài liệu tham khảo cho vận hành key, xác thực endpoint và claim transaction. [Stripe API keys](https://docs.stripe.com/keys) · [OWASP REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) · [PostgreSQL 16 INSERT](https://www.postgresql.org/docs/16/sql-insert.html)

## Dashboard

### USER · Tích hợp API

Đường dẫn frontend đề xuất `/account/api`.

| Màn hình | Nội dung và thao tác |
| --- | --- |
| Tổng quan | Số dư khả dụng và nút **Nạp ví** tới trang Ví. Bộ lọc ngày và key. Các chỉ số **Đã nhập**, **Đã bán** với nhãn do đối tác báo cáo, **Tiền nhập thuần**, **Tiền bán lẻ thuần**, **Chênh lệch gộp**. Có độ phủ đồng bộ cạnh chỉ số bán lẻ. |
| API keys | Tên, prefix che, scope, trạng thái, ngày tạo, lần dùng gần nhất. Nút **Tạo key** mở form đặt tên và chọn quyền. Lần tạo thành công có nút sao chép. **Thu hồi** xác nhận theo tên/prefix và refresh danh sách. Hướng dẫn dùng key mới khi mất secret. |
| Đơn API | Mã đơn MMO, mã đơn bên đối tác, tên hàng, key tạo đơn, giờ mua, giá nhập, hoàn ví, trạng thái giao và trạng thái đồng bộ. Dòng thiếu dữ liệu hiển thị “Chưa có dữ liệu bán lẻ”. Bấm vào đơn để xem metadata và liên kết tới chi tiết đơn cá nhân hiện có. |
| Hướng dẫn | Base URL, header, scope, cách lấy tồn, mua, giao và đồng bộ. Copy request với placeholder. Hướng dẫn retry, xoay key và xử lý thiếu ví hoặc hết hàng. |

### ADMIN · Đối tác API

Đường dẫn frontend đề xuất `/admin/partners`.

| Màn hình | Nội dung và thao tác |
| --- | --- |
| Tổng quan | Lọc theo khoảng ngày, user, key. Hiển thị số tài khoản đã xuất kho, tổng trừ ví, tổng hoàn ví, doanh thu thuần. Bảng mặc định có một dòng mỗi user, số key hoạt động và tiền nạp SePay đã xác nhận theo mốc xác nhận riêng. |
| Bảng key | Một dòng theo key, gồm user, tên/prefix, trạng thái, ngày tạo/lần dùng, số món đã giao và gross/refund/net trong kỳ. Có dòng zero cho key chưa có đơn, cả key đã thu hồi. |
| Đối soát | Chọn user để xem khoản nạp và trạng thái ngân hàng, chọn key để drill-down order cùng các dòng debit/refund. Hiển thị chênh lệch giữa snapshot và ledger. Các thao tác ở đây là đọc và điều hướng. |

## Cấu trúc và kiểm thử

- [spec.md](spec.md) chứa yêu cầu và tiêu chí nghiệm thu.
- [data-model.md](data-model.md) chứa schema đề xuất, khóa và cách tính.
- [contracts](contracts/README.md) chứa hợp đồng API. [quickstart.md](quickstart.md) dùng để thử luồng đối tác.
- [tasks.md](tasks.md) chứa các bước triển khai. Khi chạy công cụ Spec Kit hiện có, đặt biến môi trường `SPECIFY_FEATURE_DIRECTORY=specs/007-user-partner-api` cho phiên làm việc. Các tài liệu draft dùng chung cấu trúc của template hiện có.

Kiểm tra riêng các cuộc đua giữa hai lần mua hoặc giữa web và API, giữa revoke và checkout, và giữa hai lần sửa báo cáo bán lẻ. Dùng fixture cũ để kiểm tra đơn web, giỏ, SePay và hoàn tiền. Chạy `npm run build`, `npm run lint`, migration up/down/up trên DB test, suite tích hợp và kiểm tra secret response/log. Khi có code FE, chạy lint/build và thử cả hai dashboard.
