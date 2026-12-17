> Nguồn: `docs/rule/business.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Quy tắc nghiệp vụ shop một chủ

Scope: Internal

Các quy tắc dưới đây áp dụng khi sửa nghiệp vụ backend, frontend, schema và API. Đọc [bối cảnh nghiệp vụ và yêu cầu khách hàng](../../004-single-owner-shop/contracts/business/single-owner-shop.md) để xác định hai dịch vụ trong phạm vi cập nhật ngày 03/12/2026.

## 1. Chủ thể và quyền

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-01 | Chỉ có một chủ thể bán hàng là shop; khách mua từ shop | Không thêm shop/seller ownership vào product, kho, đơn chỉ để hợp thức hóa code cũ |
| BIZ-02 | Role được hỗ trợ: `USER`, `ADMIN`; chủ shop dùng `ADMIN` | Bán hàng là công việc của chủ shop, không cần role `SELLER` |
| BIZ-03 | Đăng ký công khai luôn tạo USER; tạo/sửa account không tự tạo role từ chuỗi tùy ý | Thử `SELLER`/role lạ phải bị từ chối theo hợp đồng đích |
| BIZ-04 | Không tự nâng account seller cũ thành admin; không làm mất admin hoạt động cuối cùng | Đối chiếu mapping chuyển role, test khóa/xóa/hạ quyền đồng thời |
| BIZ-05 | Backend kiểm tra quyền và chủ sở hữu tài nguyên; FE chỉ hỗ trợ trải nghiệm | Sửa localStorage hoặc gọi API trực tiếp không được vượt quyền |
| BIZ-06 | Admin thử mua qua API cá nhân chỉ dùng dữ liệu cá nhân, giá khách hàng và cùng ràng buộc tiền/kho | Quyền quản trị không tự tạo giảm giá hoặc miễn thanh toán |

## 2. Hàng, kho và đơn

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-07 | Kho (Product) và tài khoản (inventory) thuộc shop; admin quản lý kho chung. Shop không bán theo biến thể (spec 008, chốt 17/12/2026) | Không có “kho riêng của admin” hoặc “kho seller” |
| BIZ-08 | Kho (Product) chứa nhiều tài khoản và quy định thời hạn bảo hành chung. Mỗi tài khoản (inventory) có giá bán riêng và là đơn vị hàng có thể giao. Mỗi ô TikTok đại diện cho một tài khoản cụ thể theo REQ-02 | Khách chọn tài khoản nào thì đơn hàng ghi nhận đúng tài khoản đó. Đối chiếu tồn kho với dữ liệu inventory |
| BIZ-09 | Payload hàng số mã hóa khi lưu; list/detail admin không lộ payload; giao hàng đúng chủ đơn | Không log payload, token, mật khẩu hoặc secret trong metadata/audit |
| BIZ-10 | Một inventory item không giao cho hai đơn; hàng `SOLD` không quay lại `AVAILABLE` | Kiểm tra tranh mua cùng hàng và workflow bảo hành thay thế riêng |
| BIZ-11 | Checkout xác thực giỏ, tính tiền ở backend, ghi đơn/ledger/kho nhất quán trong transaction | Thiếu tiền/hết hàng phải hủy thay đổi liên quan, tránh debit dở dang |
| BIZ-12 | Giữ snapshot giá, sản phẩm và bảo hành lúc mua | Sửa catalog hoặc bỏ seller không sửa lại lịch sử đơn |

**Transaction**: nhiều thay đổi DB cùng thành công hoặc cùng hủy. **Concurrency**: nhiều yêu cầu chạy cùng lúc; phải dùng khóa/cập nhật có điều kiện phù hợp để hai khách không mua cùng hàng. Không dùng mỗi việc ẩn nút hoặc kiểm tra tồn ở FE để bảo đảm quy tắc này.

## 3. Giá, tiền và dịch vụ

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-13 | Không có sellerCode, seller discount, ví nhận tiền hay bước chia hoa hồng seller trong luồng shop đích | Không đổi tên seller thành admin rồi giữ lại nghiệp vụ cũ |
| BIZ-14 | Tiền giữ dạng decimal string ở API/TS; tính bằng công cụ tiền hiện có, không dùng phép tính số thực JS cho nghiệp vụ | Tránh sai số; đối soát số dư và ledger |
| BIZ-15 | Checkout/refund/callback giữ cơ chế chống xử lý lặp theo hợp đồng từng API | Idempotency: gửi lại cùng yêu cầu không ghi tiền/giao hàng lần hai |
| BIZ-16 | Hoàn tiền đi qua workflow: với mọi đơn, admin chuyển khoản tay cho khách và hệ thống chỉ ghi nhận, không cộng ví; không sửa số dư bằng UI hoặc sửa lịch sử cho khớp | Theo dõi được nguyên nhân và số tiền đã hoàn |
| BIZ-17 | Chốt cách báo giá và tính tiền cho Buff tương tác trước khi triển khai thanh toán | Kế thừa và thay thế luồng tính giá cũ của Chung Sức |
| BIZ-18 | Áp dụng REQ-01 khi xác định danh mục dịch vụ dành cho khách | Hai dịch vụ chính thức là **Bán tài khoản TikTok** (thay *Bán tài nguyên*) và **Buff tương tác** (thay *Chung Sức*) |
| BIZ-19 | Nhà cung cấp hoặc nhiều công cụ bên ngoài không tự trở thành nhiều người bán trên website | Shop vẫn chịu trách nhiệm với khách; giữ quyền truy cập dữ liệu theo account |

## 4. API và vòng đời dữ liệu

- **BIZ-20:** API vận hành shop kiểm tra quyền `ADMIN`. API cá nhân kiểm tra phiên và quyền sở hữu dữ liệu. Guard thực thi quyền cho từng API.
- **BIZ-21:** Giữ API seller ở trạng thái ngừng phục vụ theo [bản ghi triển khai](../../004-single-owner-shop/history/changes/seller-role-disabled-2026-10-23.md). Việc gỡ API và xử lý dữ liệu lịch sử cần quyết định riêng.
- **BIZ-22:** Mọi thay đổi schema qua migration mới, không sửa lịch sử migration đã phát hành và không bật `synchronize` để tự xóa cấu trúc.
- **BIZ-23:** Giữ account ID, ví, ledger, đơn và snapshot khi chuyển role seller. Archive/drop chỉ sau kiểm kê FK, consumer, sao lưu, thử khôi phục và đối soát.
- **BIZ-24:** Đổi role phải xem lại token/session đang tồn tại. Không mặc định token cũ tự cập nhật hoặc mọi endpoint đều đọc lại DB.
- **BIZ-25:** Seed không tạo lại seller/code/rule giá seller. Không quảng bá tài khoản demo cũ như cách vận hành shop.

## 5. Quy tắc viết và dùng tài liệu

- **BIZ-26:** Dùng [yêu cầu khách hàng](../../004-single-owner-shop/contracts/business/single-owner-shop.md) làm căn cứ cho phạm vi đích. Tra cứu [tài liệu Buff tương tác](../../004-single-owner-shop/contracts/business/buff-tuong-tac.md) khi cần hiểu nghiệp vụ campaign/yêu cầu xử lý.
- **BIZ-27:** Phân biệt hành vi đã đối chiếu trong mã nguồn, yêu cầu khách đã xác nhận và các quyết định còn mở. Giải thích thuật ngữ bằng tiếng Việt ngay lần đầu dùng.
- **BIZ-28:** Không ghi “đã sửa”, “đã chạy”, “đã bảo đảm” nếu chỉ mới có docs hoặc test chưa chạy. Luôn dẫn file/hàm làm bằng chứng cho phát biểu về code.
- **BIZ-29:** Giữ rule kỹ thuật về schema, helper, cấu trúc và frontend hiện có; “cyber marketplace” trong design chỉ là tên phong cách giao diện, không xác định mô hình nhiều người bán.

## 6. Quy tắc bổ sung theo spec 005 (dự kiến)

Nguồn: [spec 005](../../005-admin-panel/spec.md). Các quy tắc này chưa triển khai; vai trò vẫn chỉ `USER` và `ADMIN` (BIZ-02 không đổi).

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-30 | Điều chỉnh số dư thủ công bắt buộc `reason` (5 đến 500 ký tự) và `Idempotency-Key`, ghi đúng một dòng ledger `ADMIN_ADJUSTMENT` kèm `adminId` và một audit; không làm số dư âm; không sửa/xoá ledger, sửa sai bằng điều chỉnh ngược chiều | Cụ thể hoá BIZ-16; test gửi lặp key và trừ đồng thời |
| BIZ-31 | Tiền thưởng khuyến mãi nạp là dòng ledger riêng `DEPOSIT_BONUS` tham chiếu giao dịch nạp, cùng transaction, idempotent theo giao dịch gốc | Callback lặp không thưởng lần hai; nạp có mốc tạo đúng 2 dòng ledger |
| BIZ-32 | Duyệt nạp thủ công chỉ cộng ví một lần, idempotent theo key và id yêu cầu; yêu cầu đã xử lý trả `409` | Hai admin duyệt cùng lúc chỉ một thành công |
| BIZ-33 | Affiliate của shop tách hoàn toàn khỏi Hoàn Phí 247: không dùng chung route, bảng, mã hay ledger với `cashback/*` | Kiểm tra affiliate không đọc/ghi `CashbackConnection` |
| BIZ-34 | Lợi nhuận tính từ snapshot `OrderItem.unitCost` lúc mua; đổi `costPrice` sau không đổi đơn cũ; thiếu giá vốn coi là `0` và đánh dấu `costMissing` | Kết hợp BIZ-12; test sửa giá vốn sau khi mua |
| BIZ-35 | Xuất kho mặc định che payload; chỉ `includePayload=true` mới trả payload thật và phải ghi audit (ai, số lượng, bộ lọc, không ghi nội dung). Thao tác kho hàng loạt không bao giờ chạm item `SOLD` | Kết hợp BIZ-09, BIZ-10 |
| BIZ-36 | Secret cài đặt (`smtp.password`, `telegram.botToken`) chỉ ghi, mã hoá khi lưu, response chỉ trả `...Configured`, audit che. Bảo trì không chặn `/admin/*`, đăng nhập và webhook thanh toán | Không mất tiền khách khi bật bảo trì |
| BIZ-37 | Tiền tệ/ngôn ngữ chỉ để hiển thị; ví, ledger, checkout, đơn luôn `VND` | Cập nhật `Currency` không đổi số tiền lưu |
| BIZ-38 | Ví và SePay Direct là hai cơ chế thanh toán riêng. QR nạp ví cộng số dư; QR SePay Direct trả cho đúng một đơn, không cộng/trừ bất kỳ ví nào, kể cả ví admin/shop | Đơn direct `PAID` không có `WalletTransaction`; đối soát qua mã thanh toán ([đặc tả](../../002-shopping-commerce-finance/DIRECT_PAYMENT_FEATURE.md)) |

## 7. Quy tắc nghiệp vụ bán TikTok account (REQ-01)

Nguồn: [Nghiệp vụ bán TikTok](../../004-single-owner-shop/contracts/business/single-owner-shop.md), yêu cầu mới ngày 05/12/2026.

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-TIKTOK-01 | API list inventory items chỉ trả status = AVAILABLE; không trả RESERVED/SOLD/VOID | Khách không thấy account đã bán hoặc đang giữ |
| BIZ-TIKTOK-02 | Tách rõ publicMetadata (followerCount, niche, engagementRate) và previewImages public cho khách xem; encryptedPayload (credentials) chỉ chủ đơn COMPLETED xem | Bảo mật theo BIZ-09, không lộ username/password trước mua |
| BIZ-TIKTOK-03 | Rating aggregate query từ bảng product_reviews JOIN inventory_item_id; cache kết quả, invalidate khi có review mới | Performance, consistency |
| BIZ-TIKTOK-04 | Pagination bắt buộc cho list inventory items; không có option "trả tất cả" | Tránh query quá lớn khi shop có hàng nghìn account |
| BIZ-TIKTOK-05 | ~~Nếu variantId trong query không thuộc productId thì trả 400 BAD_REQUEST~~ Đã bỏ: không còn biến thể, tài khoản lọc trực tiếp theo `productId` (spec 008) | Không còn FK biến thể để validate |

## 8. Quy tắc review và rating

Nguồn: [Review system](../../004-single-owner-shop/contracts/business/single-owner-shop.md), yêu cầu mới ngày 05/12/2026.

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-REVIEW-01 | User chỉ review account ĐÃ MUA (phải có OrderItem thuộc họ, Order status = COMPLETED) | Chống review fake, verified purchase badge |
| BIZ-REVIEW-02 | Mỗi OrderItem chỉ được review 1 lần (UNIQUE constraint order_item_id); retry gửi lại trả 409 CONFLICT | Idempotency tự nhiên, không spam review |
| BIZ-REVIEW-03 | Review gắn với InventoryItem cụ thể (không phải Product chung); rating aggregate theo inventory_item_id | Khách đánh giá TỪNG account, không đánh giá product chung |
| BIZ-REVIEW-04 | Sau khi tạo review thành công, invalidate cache rating aggregate của InventoryItem tương ứng | Đảm bảo rating hiển thị realtime |
| BIZ-REVIEW-05 | Rate limit 10 reviews/day/user để chống spam | Anti-abuse, kết hợp với BIZ-REVIEW-01/02 |

## 9. Quy tắc chuẩn hóa nghiệp vụ và UI/UX quản trị (cập nhật 15/12/2026)

Nguồn: kiểm kê tài liệu nghiệp vụ UI/UX → Backend (15/12/2026).

| Mã | Quy tắc | Vì sao / cách kiểm tra |
| --- | --- | --- |
| BIZ-UI-01 | Hệ thống chỉ có đúng **2 danh mục cố định (hardcoded)**: **Sản phẩm TikTok** và **Sản phẩm Buff tương tác**. Không có CRUD danh mục ở admin | Danh mục đi liền loại sản phẩm; bỏ tab/API tạo-sửa-xóa danh mục |
| BIZ-UI-02 | Tách bạch sản phẩm TikTok và dịch vụ Buff tương tác: `/admin/catalog` **chỉ hiển thị và quản lý Sản phẩm TikTok** (ẩn hoàn toàn sản phẩm nội bộ `buff-<slug>`, vì Buff quản lý trọn vẹn ở `/admin/buff`); trạng thái `INACTIVE` (Ngừng bán) ẩn đồng nhất trên storefront | Tránh mâu thuẫn trạng thái giữa Admin và User |
| BIZ-UI-03 | Kho hàng (`/admin/inventory`) và Nhập hàng **chỉ áp dụng cho tài khoản TikTok**; Buff tương tác gọi API nhà cung cấp ngoài, không quản lý kho. Nhập hàng loạt hỗ trợ file `.txt` (chọn delimiter + header) và `.xlsx` với Preview 5 dòng, map cột tách bạch `payload` (mã hóa) / `publicMetadata` (công khai) / `costPrice` / `ignore`, kiểm tra lệch cột trước khi lưu và lưu thành Preset | Khớp quy trình nhập acc thực tế, BIZ-09, BIZ-TIKTOK-02 và spec 005 FR-004 |
| BIZ-UI-04 | Mọi ID/mã khi tạo mới (sản phẩm, kho, voucher, đơn...) do hệ thống tự sinh (auto-generated). Trên UI, ID dài hiển thị rút gọn dạng `5 ký tự đầu + .... + 4 ký tự cuối` (ví dụ `tktok_...._qWZt`) | Giảm lỗi nhập tay và tránh vỡ layout bảng |
| BIZ-UI-05 | Không hiển thị tên cổng thanh toán "SePay" ở mọi trang giao diện phía khách (non-admin); chỉ giữ trong khu vực quản trị `/admin/*` và mã enum/API nội bộ | Bảo mật thương hiệu/cổng thanh toán trên storefront |
| BIZ-UI-06 | Các tính năng thừa đã chốt **gỡ bỏ hoàn toàn cả FE, BE và DB** (qua migration mới theo Hiến pháp IV): **Mùa / Sự kiện** (`seasons`), **Gói sản phẩm** (`packages`) và **Bán thử sản phẩm** (`ProductTestCampaign`) | Dọn sạch nghiệp vụ kế thừa không còn phù hợp mô hình shop |
| BIZ-UI-07 | Trang danh sách admin phân tách rạch ròi trạng thái `loading` → `error` → `empty` → `data`; không bao giờ hiển thị đồng thời lỗi tải dữ liệu (`AdminError`) và trạng thái trống (`AdminEmpty`) | Sửa lỗi nhầm lẫn UX (như `/admin/orders`) |
| BIZ-UI-08 | Khu vực `/admin/integrations` chuyển từ CRUD endpoint tool rời rạc sang **Partner API Integration** (đấu API B2B kèm tài liệu API/OpenAPI trả từ backend); chi tiết ở [spec 007](../../007-user-partner-api/spec.md) | Hệ `AutomationModule` cũ đã gỡ 13/12/2026 |

Khi review thay đổi, dùng các mã `BIZ-*` để chỉ rõ quy tắc liên quan và dẫn kết quả kiểm thử. **Review** là đọc/kiểm tra thay đổi trước khi đưa vào sử dụng; không cần đưa toàn bộ bảng quy tắc vào giao diện dành cho khách.
