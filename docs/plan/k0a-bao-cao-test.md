# Báo cáo test K0a: các test đã viết mới hoặc sửa

Ngày 16/12/2026. Chạy bằng `npm run test:staging` trên staging Docker local (PostgreSQL `:5434/mmo_staging`, Redis `:6380`, API cổng 4100). Báo cáo chỉ liệt kê test Claude đã viết mới hoặc sửa trong đợt K0a. Các test khác trong cùng file giữ nguyên, không liệt kê ở đây.

Kết quả cả bộ ở lần chạy cuối: **146 đạt, 18 lỗi** (164 test). Trong các test dưới đây, chỉ 3 test polling QR còn lỗi, do code sản phẩm (mục 3).

Quy ước: "admin" là admin seed của staging, "userA"/"userB" là tài khoản USER mới đăng ký cho từng test. Tiền là chuỗi thập phân VND.

## 1. Seed dữ liệu staging

File `tests/staging/seed.staging.ts`, chạy bằng `npm run staging:seed`.

| Tên test | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|
| `seed K0a staging data` | `NODE_ENV=staging`. DB chưa có sản phẩm slug `k0a-tiktok-10k-20k` | Tạo sản phẩm "10K–20K" với variant `K0A-10K-20K` giá 100.000đ, bảo hành 7 ngày. Bốn tài khoản theo thứ tự A (vốn 60.000đ), B (80.000đ), C (không có vốn), D (0đ). Sản phẩm thứ hai có variant `K0A-E` giá 50.000đ, tài khoản E vốn 30.000đ. Mã `K0A10` giảm 10%, 1 lượt, 1 lượt/tài khoản, chỉ áp cho sản phẩm của B. U1, U2 mỗi người có ví 300.000đ (nạp qua webhook SePay). Ghi email, mật khẩu, ID vào `.env.staging.seed`. Nếu đã seed rồi thì dừng | Đạt. Đã đối chiếu trực tiếp trong DB |

## 2. Thu hồi phiên đăng nhập (BUG-006)

File mới `tests/security/session-revocation.spec.ts`. Thay cho phần BUG-006 của `seasons-session.spec.ts` đã xóa.

| Tên test | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|
| `BUG-006: a logged-out admin token is rejected on admin mutations` | Admin tạo một sản phẩm, rồi `POST v1/auth/logout`. Dùng lại token cũ gọi `POST v1/admin/products`, `PATCH v1/admin/products/:id`, `POST v1/admin/products/:id/variants` | Logout 201, `GET v1/auth/me` 401. Cả ba thao tác ghi đều 401 | Đạt |
| `BUG-006: a signed token without sessionId is rejected on admin mutations` | JWT ký đúng bằng `JWT_SECRET`, giữ claim của admin nhưng bỏ `sessionId`, hạn 10 phút. Gọi `GET v1/auth/me` và `POST v1/admin/products` | Cả hai đều 401 | Đạt |

## 3. Theo dõi thanh toán QR

File `tests/e2e/payment-status-polling.spec.ts`, viết lại toàn bộ. Bản cũ dùng mật khẩu admin ghi cứng, variant giả `variant-id` và cổng 3000.

Chuẩn bị chung (`placeDirectOrder`): admin tạo variant giá 100.000đ, kho 1. userA thêm vào giỏ, rồi `POST v1/checkout/direct` với `{ email, paymentMethod: 'SEPAY_DIRECT' }` và một `Idempotency-Key` mới. Kỳ vọng: 201, một lớp envelope có `data.orderId` và `data.paymentCode`.

| Tên test | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|
| `GET /v1/orders/:orderId/payment-status - owner access` | userA gọi `GET v1/orders/:orderId/payment-status` | 200. `data.orderId` đúng đơn, có `paymentStatus`, `orderStatus`, `remainingSeconds >= 0` | **Lỗi** |
| `GET /v1/orders/:orderId/payment-status - payment code access (guest)` | Khách không đăng nhập gọi API trên với `?paymentCode=<mã>` | 200, `data.orderId` đúng đơn | **Lỗi** |
| `GET /v1/orders/:orderId/payment-status - access denied without auth` | Khách không đăng nhập, không có `paymentCode` | 403, theo hợp đồng `GET_orders_id_payment_status.md` | **Lỗi** |

Nguyên nhân: cả ba lỗi ngay ở bước chuẩn bị. `POST /checkout/direct` trả envelope bọc hai lớp (`data.data.orderId`), vì service đã trả `{ success, data }` rồi controller bọc thêm bằng `createApiResponse`. Đây là lỗi code. Ca thứ ba còn có thể lệch thêm một chỗ: lần chạy trước khi viết lại cho thấy API trả 401 thay vì 403.

## 4. Price engine

**Price engine** là bộ tính giá ở `POST v1/pricing/calculate` (`src/modules/pricing/services/price-engine.service.ts`). Nó tính lần lượt: giá gốc của sản phẩm, rồi giá theo tier nếu có, rồi trừ mã giảm giá, cuối cùng không cho thấp hơn giá sàn. **Tier** là một dòng trong bảng `price_tiers`: "sản phẩm X, role Y, mua từ a đến b cái thì mỗi cái giá Z".

> **Ghi chú 16/12/2026: shop không cần tier.** Bán tài khoản TikTok không đi qua price engine. Checkout tính `variant.price × quantity`, và theo D1 mỗi tài khoản chỉ bán một lần. Price engine chỉ còn được Buff gọi (`buff-tuong-tac.service.ts`, FE `BuffOrderForm`). Giá Buff thật nằm ở `basePrice` của sản phẩm ẩn của từng gói, tính bằng công thức hoa hồng trong `buff-pricing.ts`. Không có API hay màn hình admin nào tạo tier. Chỉ script seed Buff chèn tier mẫu, có thể đè lên giá Buff mà admin không biết. Hướng đề xuất: ở K5, Buff tự tính giá bằng `buff-pricing.ts` và bỏ price engine. Khi đó các test tier dưới đây xóa theo. Trước đó cần kiểm tra bảng `price_tiers` trên DB thật có dòng nào không. Xem dòng "Price engine" trong bảng 18 lỗi của [kế hoạch](../../../MMO_Shopping_FE/docs/ke-hoach-kinh-doanh.md).

File `tests/pricing/price-engine.spec.ts`. Bỏ các test seasons, packages và mã seller vì các phần này đã gỡ. Các test có role SELLER được viết lại theo hai role USER và ADMIN. Bảng dưới chỉ gồm các test mới hoặc viết lại, cả bốn đều đạt.

| Tên test | Kiểm tra điều gì | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|---|
| `every account is priced with the USER tier (single-owner shop)` | Engine gán cứng `roleCode = 'USER'` (spec 004 bỏ giá theo role), nên admin cũng trả giá như khách | Giá gốc 100.000đ. Tier USER 95.000đ, tier ADMIN 60.000đ. userA rồi admin gọi `POST v1/pricing/calculate` | Cả hai nhận `finalPrice = 95000.0000`. Tier ADMIN không bao giờ được áp | Đạt |
| `discounts are applied sequentially, not added together` | Mỗi bước giảm tính trên giá của bước trước, không cộng phần trăm | Giá gốc 100.000đ, tier USER 90.000đ, mã giảm 10% | 90.000đ − 10% = `finalPrice 81000.0000`, `totalDiscount 19000.0000`, `discountPercentage 19.00`. Nếu cộng dồn (20% của 100.000đ) sẽ ra 80.000đ, là sai | Đạt |
| `retired pricing inputs (sellerCode, seasonId, packageId) are rejected` | Request tính giá chỉ còn nhận `productId`, `quantity`, `couponCode`. Backend từ chối trường lạ, nên client cũ biết ngay trường đã bị bỏ thay vì tưởng mình được giảm | Ba request, mỗi request thêm một trường `sellerCode`, `seasonId` hoặc `packageId` | Cả ba trả 400 | Đạt |
| `BUG-009: a USER cannot obtain ADMIN pricing by sending another accountId` | Controller bỏ qua `accountId` trong body và lấy danh tính từ token | Tier USER 95.000đ, tier ADMIN 60.000đ. userA dùng token của mình nhưng gửi `accountId` của admin trong body | 400/403, hoặc 201 với `finalPrice = 95000.0000` (giá của userA). Trả 95.000đ là đúng, không phải lỗi | Đạt |

Lưu ý về test cuối: vì engine luôn dùng tier USER, test này hiện gần như luôn đạt kể cả khi controller lấy nhầm `accountId` từ body. Nó chỉ có tác dụng nếu sau này bật lại giá theo role.

Helper `tests/helpers/db.ts` (tier không có API admin nên test chèn thẳng vào DB):

- `insertPriceTier`: bỏ cột `season_id`. Migration 1796800000000 đã xóa cột này, nên câu INSERT cũ lỗi và làm nhiều test fail dù engine không sai.
- `insertPriceRule`: bỏ, vì engine không còn bước nào đọc bảng `price_rules`.
- `deletePricingFixtures` đổi thành `deletePriceTiers`: chỉ dọn các tier mà test đã tạo.

## 5. Các test sửa nhỏ

| File | Tên test | Đã sửa | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|---|---|
| `tests/commerce/refund.spec.ts` | `refund requires an Idempotency-Key and the ADMIN role` | Đổi tài khoản SELLER thành userB | userA có một đơn đã mua. Hoàn tiền không có key, hoàn bởi khách không đăng nhập, bởi chính userA, bởi userB, và hoàn một đơn không tồn tại | Lần lượt 400, 401, 403, 403, 404. Ví userA vẫn `0.0000` | Đạt |
| `tests/identity/admin-account-session1.spec.ts` | `concurrent requests with the same Idempotency-Key do not abort PG transaction or duplicate records` | Đọc `data.deposit` thay cho `data.paymentTransaction` | userA gửi đồng thời hai `POST v1/deposits` 50.000đ cùng một `Idempotency-Key` | Cả hai 201, cùng `deposit.id`. DB chỉ có 1 dòng `payment_transactions` | Đạt |

Cũng trong `admin-account-session1.spec.ts`, đã xóa test seasons BUG-006 (chuyển sang mục 2).

## 6. Xác thực email OTP

File `tests/e2e/002-identity/email-verification.spec.ts`. Chỉ sửa phần chạy: gọi theo baseURL thay vì `localhost:3000`, và xóa bộ đếm `otp:verify:*` trong Redis trước mỗi ca (helper mới `tests/helpers/redis.ts`). Kỳ vọng của từng test giữ nguyên.

| Tên test | Input | Output kỳ vọng | Kết quả |
|---|---|---|---|
| `should send OTP successfully` | `POST v1/send-email-otp` với email hợp lệ | 200, `message = OTP_SENT_SUCCESSFULLY` | Đạt |
| `should reject invalid email format` | email `invalid-email` | 400 | Đạt |
| `should verify OTP successfully` | Gửi OTP rồi xác minh với `123456` | 400 `INVALID_OTP_CODE` nếu sai mã. Nếu trúng: 200, có `verificationToken`, `expiresIn = 1h` | Đạt |
| `should reject invalid OTP code format` | `otpCode` 5 chữ số `12345` | 400 | Đạt |
| `should enforce send rate limit` | Gửi OTP 4 lần liên tiếp cho cùng email | 3 lần đầu 200, lần thứ 4 là 400 `SEND_RATE_LIMIT_EXCEEDED` | Đạt |
| `should enforce max verification attempts` | Gửi OTP, rồi xác minh sai `000000` 6 lần | 5 lần đầu 400 `INVALID_OTP_CODE`, lần thứ 6 là 401 `MAX_ATTEMPTS_EXCEEDED` | Đạt |
| `should expire OTP after 10 minutes` | Gửi OTP rồi xác minh `123456` | 200, hoặc 400 với `INVALID_OTP_CODE`/`OTP_EXPIRED_OR_NOT_FOUND` | Đạt |

## 7. Danh sách endpoint trong test phân quyền và hợp đồng API

Chỉ đổi danh sách đầu vào. Bỏ seasons, packages, `sellers/*`, `analytics/test-campaigns` vì các endpoint này đã gỡ hoặc đã có test 410 riêng.

| File | Tên test | Input sau khi sửa | Output kỳ vọng | Kết quả |
|---|---|---|---|---|
| `rbac.spec.ts` | `anonymous cannot read back-office data` | Khách không đăng nhập gọi GET `analytics/profit-records`, `analytics/profit-summary`, `purchase/batches`, `purchase/cost-tiers`, `coupons/usage`, `coupons/:id/stats` | Tất cả 401 | Đạt |
| `rbac.spec.ts` | `USER cannot read back-office data` | userA gọi cùng danh sách trên | Tất cả 403 | Đạt |
| `rbac.spec.ts` | `anonymous cannot call back-office mutations` | Khách không đăng nhập gọi ghi `campaigns` (tạo, sửa, xóa, kích hoạt), `purchase/batches` (tạo, xóa), `coupons/usage`, `PATCH coupons/:id/products` | Tất cả 401 | Đạt |
| `rbac.spec.ts` | `USER cannot call back-office mutations` | userA gọi cùng danh sách trên | Tất cả 403 | Đạt |
| `api-contract.spec.ts` | `BUG-019: newer modules use the same envelope` | Khách không đăng nhập gọi `GET v1/campaigns` | 200, body có trường `success` | Đạt |
| `api-contract.spec.ts` | `BUG-018: malformed UUID path params return a clean 400 without database details` | 7 request với ID `not-a-uuid`: orders, cart items, admin orders, admin accounts, admin inventory, products, campaigns | 400 hoặc 404, body không lộ lỗi DB (`invalid input syntax`, `QueryFailedError`) | Đạt |
| `api-contract.spec.ts` | `BUG-005: newer modules also reject unknown fields and wrong types` | `pricing/calculate`, `coupons/validate`, `campaigns` với trường lạ hoặc sai kiểu | Tất cả 400 | Đạt |

## 8. Test đã xóa

| File | Test | Lý do |
|---|---|---|
| `tests/security/seasons-session.spec.ts` (cả file, 7 test) | Seasons RBAC, vòng đời, ngày, BUG-005/006 | Module seasons đã gỡ ở migration 1796800000000. BUG-006 chuyển sang mục 2 |
| `rbac.spec.ts` | `SELLER is rejected with 403 on admin APIs`, `SELLER cannot read admin-only analytics and purchase data` | Role SELLER đã ngừng (spec 004) |
| `data-leak.spec.ts` | `seller profile responses must not embed the account password hash` | `/sellers/*` luôn trả 410, không còn dữ liệu hồ sơ |
| `price-engine.spec.ts` | `seasonal rules outside their validity window are ignored`, `package price applies only to allowed roles`, 2 test package BUG-009, `unknown or inactive seller codes give no discount`, `BUG-009: seller referral rules ...` | Seasons, packages, mã seller đã gỡ. Đầu vào cũ giờ bị từ chối 400 (mục 4) |
| `admin-account-session1.spec.ts` | `seasons mutations reject logged-out admin tokens and sessionless JWTs (BUG-006)` | Như trên, đã chuyển sang mục 2 |

Fixture `seller` trong `tests/fixtures/auth.fixture.ts` đã bỏ. `createAccountWithRole` giờ chỉ nhận `'USER' | 'ADMIN'`.
