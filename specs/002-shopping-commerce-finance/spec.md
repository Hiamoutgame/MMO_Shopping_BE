# Feature Specification: Mua sắm, thương mại, tài chính và kho hàng

**Feature Branch**: `002-shopping-commerce-finance`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Luồng mua hàng của khách và vận hành của chủ shop: giỏ hàng, yêu thích, lượt xem sản phẩm; checkout, đơn hàng, hoàn tiền, voucher; ví, sổ giao dịch, nạp tiền SePay và callback; kho hàng số do admin quản lý."

Dự thảo checkout theo một inventory item dành cho backend đối tác dùng lại ví, ledger và kho của mảng này. [Spec API bán lại 007](../007-user-partner-api/spec.md)

> **Cập nhật 17/12/2026 (spec 008):** bỏ `ProductVariant`. Giỏ, checkout ví, QR và kho dùng tài khoản (`InventoryItem`) có `productId` và `price` riêng. Xem [spec 008](../008-remove-product-variant/spec.md); phần mô tả cũ về variant trong file này đã được thay. Triển khai code đang thực hiện.

## User Scenarios & Testing *(mandatory)*

<!--
  Mảng này gom bốn module backend: shopping, commerce, finance, inventory. Hợp đồng
  endpoint nằm trong contracts/<module>/. Quy ước chung (envelope, idempotency, BIZ-*)
  nằm ở ../000-foundation/. Mỗi user story có thể rà soát và kiểm thử độc lập.
-->

### User Story 1 - Giỏ hàng, yêu thích và lượt xem sản phẩm (Priority: P1)

Là khách (`USER`), tôi thêm tài khoản TikTok đang bán vào giỏ, xoá khỏi giỏ, lưu sản phẩm
yêu thích và để hệ thống ghi nhận lượt xem, để chuẩn bị cho bước thanh toán.

Nguồn: [GET /cart](contracts/shopping/GET_cart.md),
[POST /cart/items](contracts/shopping/POST_cart_items.md),
[DELETE /cart/items/{id}](contracts/shopping/DELETE_cart_items_id.md),
[GET /favorites](contracts/shopping/GET_favorites.md),
[POST /favorites](contracts/shopping/POST_favorites.md),
[DELETE /favorites/{productId}](contracts/shopping/DELETE_favorites_product_id.md),
[POST /product-views](contracts/shopping/POST_product_views.md),
`US-USR-08`, `US-USR-09`, `US-USR-10` trong
[user-story](../000-foundation/contracts/user-story.md).

**Why this priority**: Giỏ hàng là đầu vào bắt buộc của checkout; không có giỏ thì không có đơn.

**Independent Test**: Gọi tuần tự các endpoint shopping bằng một tài khoản `USER` và kiểm
tra dữ liệu chỉ thuộc về tài khoản đó; rà `src/modules/shopping/services/shopping.service.ts`
và `src/modules/shopping/controllers/shopping.controller.ts` theo `FR-001..FR-005`.

**Acceptance Scenarios**:

1. **Given** một tài khoản đã có trong giỏ, **When** gọi `POST /api/v1/cart/items` với cùng
   `inventoryItemId`, **Then** trả `200` với dòng hiện có, không tạo dòng trùng trong cùng
   giỏ và không có `quantity` (spec 008).
2. **Given** một cart item của tài khoản A, **When** tài khoản B gọi `DELETE`
   trên item đó, **Then** request bị từ chối và dữ liệu không đổi.
3. **Given** khách đã yêu thích một product, **When** thêm lại cùng product, **Then**
   không phát sinh bản ghi favorite thứ hai (unique `(accountId, productId)`).
4. **Given** một khách chưa đăng nhập, **When** gọi `POST /api/v1/product-views` kèm
   `sessionId`, **Then** lượt xem được ghi theo anonymous session.

---

### User Story 2 - Thanh toán bằng ví và áp voucher (Priority: P1)

Là khách, tôi thanh toán giỏ hàng bằng số dư ví, có thể kiểm tra và áp mã voucher, để nhận
hàng số ngay trong một thao tác.

Nguồn: [POST /checkout](contracts/commerce/POST_checkout.md),
[POST /vouchers/validate](contracts/commerce/POST_vouchers_validate.md),
`US-USR-12`, `US-USR-13`,
[BIZ-10..16](../000-foundation/contracts/rule-business.md),
[API shop một chủ](../004-single-owner-shop/contracts/api-single-owner-shop.md).

**Why this priority**: Đây là luồng tạo doanh thu và là nơi có rủi ro mất tiền, bán trùng hàng.

**Independent Test**: Chạy concurrency test hai checkout song song trên cùng ví/cùng
inventory và idempotency test replay `Idempotency-Key` trên `src/modules/commerce/services/commerce.service.ts`;
kiểm tra DTO không nhận `sellerId`, `sellerCode` hay giá từ frontend.

**Acceptance Scenarios**:

1. **Given** giỏ hợp lệ và ví đủ tiền, **When** `POST /api/v1/checkout` kèm
   `Idempotency-Key`, **Then** ví bị trừ, ledger được ghi, inventory chuyển trạng thái
   và đơn được tạo trong cùng một transaction.
2. **Given** một request đã checkout thành công, **When** gửi lại với cùng
   `Idempotency-Key`, **Then** trả lại đơn đã tạo, không trừ tiền lần hai.
3. **Given** voucher hết hạn, chưa tới giờ, dưới `minOrderAmount` hoặc hết
   `usageLimit`/`perAccountLimit`, **When** validate hoặc checkout, **Then** voucher bị từ chối.
4. **Given** hai checkout đồng thời cho cùng một item tồn kho cuối, **When** cả hai chạy,
   **Then** chỉ một thành công; request còn lại nhận lỗi xung đột.
5. **Given** phiên `ADMIN` gọi checkout, **When** xử lý, **Then** giỏ, ví và đơn vẫn là của
   chính account đó và không có ưu đãi tự động.

---

### User Story 3 - Đơn hàng của khách và quản trị đơn (Priority: P1)

Là khách, tôi xem danh sách đơn và chi tiết đơn (kèm payload giao hàng của chính mình).
Là chủ shop (`ADMIN`), tôi tìm/lọc đơn toàn hệ thống, xem ledger liên quan và đổi trạng thái
đơn theo transition hợp lệ.

Nguồn: [GET /orders](contracts/commerce/GET_orders.md),
[GET /orders/{id}](contracts/commerce/GET_orders_id.md),
[GET /admin/orders](contracts/commerce/GET_admin_orders.md),
[GET /admin/orders/{id}](contracts/commerce/GET_admin_orders_id.md),
[PATCH /admin/orders/{id}/status](contracts/commerce/PATCH_admin_orders_id_status.md),
`US-USR-14`, `US-USR-15`, `US-ADM-04`.

**Why this priority**: Khách cần nhận hàng và tra cứu; admin cần xử lý sự cố đơn.

**Independent Test**: Gọi `GET /orders/{id}` bằng account khác chủ đơn phải bị từ chối; gọi
`PATCH` status với transition sai phải bị từ chối; kiểm tra có audit log cho mỗi lần đổi status.

**Acceptance Scenarios**:

1. **Given** hai khách A và B, **When** B gọi `GET /api/v1/orders/{id}` của A, **Then**
   bị từ chối (không lộ payload giao hàng).
2. **Given** `ADMIN` gọi `GET /api/v1/admin/orders` với bộ lọc, **When** xử lý, **Then**
   trả danh sách phân trang toàn hệ thống theo envelope chuẩn.
3. **Given** một đơn, **When** admin `PATCH .../status` với transition không hợp lệ, **Then**
   bị từ chối; với transition hợp lệ thì cập nhật và ghi audit.

---

### User Story 4 - Hoàn tiền đơn hàng (Priority: P1)

Là chủ shop, tôi hoàn tiền một đơn (toàn phần hoặc theo `amount`) kèm lý do, để
trạng thái payment/order cập nhật nhất quán. Với mọi đơn, tôi thương lượng với khách qua
Zalo/Telegram và tự chuyển khoản; hệ thống chỉ ghi nhận, không cộng ví (chốt 14/12/2026).

Nguồn: [POST /admin/orders/{id}/refund](contracts/commerce/POST_admin_orders_id_refund.md),
`US-ADM-04`, `US-ADM-05`,
[BIZ-14..16](../000-foundation/contracts/rule-business.md).

**Why this priority**: Hoàn tiền sai hoặc lặp là mất tiền trực tiếp.

**Independent Test**: Gọi refund hai lần với cùng `Idempotency-Key` và kiểm tra
`refundedAmount` chỉ tăng một lần, ví khách không đổi; kiểm tra có audit.

**Acceptance Scenarios**:

1. **Given** đơn đã thanh toán bằng ví, **When** admin `POST .../refund` với `reason`,
   `bankReference` và `Idempotency-Key`, **Then** payment/order cập nhật trạng thái, có audit,
   ví khách không đổi.
2. **Given** refund đã xử lý, **When** replay cùng `Idempotency-Key`, **Then** trả cùng
   kết quả, không ghi nhận lần hai.
3. **Given** đơn `SEPAY_DIRECT` đã thanh toán, **When** admin hoàn với `reason` và
   `bankReference`, **Then** đơn cập nhật trạng thái và có audit, không ví nào thay đổi.

---

### User Story 5 - Quản lý voucher (Priority: P2)

Là chủ shop, tôi tạo, xem, sửa và vô hiệu voucher giảm giá để vận hành chương trình khuyến mãi.

> **Cập nhật 15/12/2026 (đã chốt — `BIZ-UI-04`, `BIZ-UI-06`):**
> - Mã voucher (`code`) tự sinh mặc định (admin có thể bấm sinh lại hoặc chỉnh nếu cần); trường Tên có gợi ý/placeholder rõ ràng trên UI.
> - Gỡ bỏ hoàn toàn phạm vi voucher theo `seasons` và `packages` (cả hai module đã chốt gỡ bỏ ở FE, BE và DB).

Nguồn: [POST /admin/vouchers](contracts/commerce/POST_admin_vouchers.md),
[GET /admin/vouchers](contracts/commerce/GET_admin_vouchers.md),
[GET /admin/vouchers/{id}](contracts/commerce/GET_admin_vouchers_id.md),
[PATCH /admin/vouchers/{id}](contracts/commerce/PATCH_admin_vouchers_id.md),
[DELETE /admin/vouchers/{id}](contracts/commerce/DELETE_admin_vouchers_id.md), `US-USR-13`.

**Why this priority**: Voucher là tính năng hỗ trợ; checkout vẫn chạy được khi không dùng voucher.

**Independent Test**: Tạo voucher trùng `code` phải bị từ chối; xoá voucher đã có
`VoucherRedemption` không được làm mất lịch sử sử dụng; chỉ `ADMIN` gọi được.

**Acceptance Scenarios**:

1. **Given** admin tạo voucher với `code`, `discountType`, `discountValue`, `startsAt`,
   `endsAt`, **When** gửi hợp lệ, **Then** voucher được tạo và xuất hiện trong danh sách.
2. **Given** voucher đã được dùng, **When** admin `DELETE`, **Then** voucher bị
   soft delete/deactivate, lịch sử `VoucherRedemption` còn nguyên.

---

### User Story 6 - Ví và sổ giao dịch (Priority: P1)

Là khách, tôi xem số dư ví VND và ledger của mình. Là chủ shop, tôi xem toàn bộ ledger và
giao dịch thanh toán để kiểm toán.

Nguồn: [GET /wallet](contracts/finance/GET_wallet.md),
[GET /wallet-transactions](contracts/finance/GET_wallet_transactions.md),
[GET /admin/wallet-ledgers](contracts/finance/GET_admin_wallet_ledgers.md),
[GET /admin/payment-transactions](contracts/finance/GET_admin_payment_transactions.md),
[GET /admin/payment-transactions/{id}](contracts/finance/GET_admin_payment_transactions_id.md),
`US-USR-11`, `US-USR-14`, `US-ADM-05`.

**Why this priority**: Ví là một trong hai cơ chế thanh toán; ledger là nguồn sự thật về số dư ví. SePay Direct không đi qua ví hay ledger ([DIRECT_PAYMENT_FEATURE.md](DIRECT_PAYMENT_FEATURE.md)).

**Independent Test**: Khách chỉ thấy ledger của ví mình; số dư bằng tổng ledger; mọi giá trị
tiền là decimal string; chỉ `ADMIN` gọi được endpoint `/admin/...`.

**Acceptance Scenarios**:

1. **Given** khách đăng nhập, **When** `GET /api/v1/wallet-transactions`, **Then** chỉ trả
   ledger của ví mình, phân trang theo envelope chuẩn.
2. **Given** `ADMIN`, **When** `GET /api/v1/admin/wallet-ledgers`, **Then** trả toàn bộ wallet
   transaction để kiểm toán.

---

### User Story 7 - Nạp tiền ví qua SePay và callback (Priority: P1)

Là khách, tôi tạo lệnh nạp, nhận mã nạp + QR + thông tin chuyển khoản, chuyển tiền và ví
được cộng tự động. Hệ thống nhận webhook/callback, chống cộng trùng, và chuyển các trường
hợp bất thường cho admin xem xét.

Nguồn: [sepay-deposit-api](contracts/finance/sepay-deposit-api.md),
[POST /deposits](contracts/finance/POST_deposits.md),
[POST /callbacks/payment-providers/{provider}](contracts/finance/POST_callbacks_payment_provider.md),
`US-USR-11`, nghiệp vụ
[sepay-deposit.md](../004-single-owner-shop/contracts/business/sepay-deposit.md)
(`DEP-01..09`).

**Why this priority**: Không có nạp tiền thì ví không có số dư, khách không mua được.

**Independent Test**: Chạy `src/modules/finance/services/deposit.integration.spec.ts` và
`src/modules/finance/services/sepay-client.service.spec.ts`; gửi webhook trùng `id` hai lần
và kiểm tra ví chỉ được cộng một lần.

**Acceptance Scenarios**:

1. **Given** khách gửi `POST /api/v1/deposits` với `amount` >= 10.000 và `Idempotency-Key`,
   **When** xử lý, **Then** tạo payment `PENDING` với mã nạp riêng và `instructions`.
2. **Given** SePay gửi webhook hợp lệ, **When** mã nạp khớp lệnh còn hiệu lực, **Then** ví
   được cộng số tiền thực nhận, ghi ledger và payment `SUCCEEDED` trong một transaction.
3. **Given** SePay gửi lại cùng giao dịch hoặc webhook và sync chạy đồng thời, **When** xử
   lý, **Then** chỉ cộng một lần.
4. **Given** giao dịch dưới mức tối thiểu, mã không tồn tại, hoặc chuyển hai lần cùng mã,
   **When** xử lý, **Then** không tự cộng mà chuyển `NEEDS_REVIEW` cho admin.
5. **Given** webhook sai/thiếu `Authorization: Apikey`, **When** gọi, **Then** `401
   INVALID_SIGNATURE` và không ghi DB.
6. **Given** khách đã có 5 lệnh nạp chưa thanh toán còn hạn, **When** tạo thêm, **Then**
   `429 TOO_MANY_PENDING_DEPOSITS`.

---

### User Story 8 - Quản lý kho hàng số (Priority: P1)

Là chủ shop, tôi nhập hàng số vào kho chung, xem, tìm và cập nhật trạng thái hàng mà
payload luôn được mã hoá và không lộ trong response.

> **Cập nhật 15/12/2026 (đã chốt — `BIZ-UI-03`, `BIZ-UI-04`):**
> - **Kho hàng CHỈ quản lý tài khoản TikTok** mà shop bán ra. Dịch vụ **Buff tương tác** gọi API nhà cung cấp ngoài nên KHÔNG thuộc kho hàng và không xuất hiện trong bộ lọc/dropdown kho.
> - **ID tự sinh và rút gọn trên UI:** mọi ID item/Kho đều tự sinh; giao diện hiển thị dạng `5 ký tự đầu + .... + 4 ký tự cuối` (ví dụ `tktok_...._qWZt`).
> - **Nhập hàng hàng loạt bằng file `.txt` / `.xlsx` (Excel) có Column Mapping & Preset:**
>   1. **Chọn file & tách cột:** `.txt` cho chọn delimiter (`|`, `:`, `;`, `,`, `Tab`, hoặc tự nhập) + checkbox *"Dòng đầu là tiêu đề/ghi chú"*; `.xlsx` tự đọc sheet và các cột.
>   2. **Preview 5 dòng đầu & Map cột:** hiển thị bảng `Cột 1 | Cột 2 | ...`, phía trên mỗi cột có dropdown gán vào 1 trong 4 nhóm:
>      - `payload` (thông tin đăng nhập — **mã hóa**, chỉ chủ đơn thấy): `username`, `password`, `email`, `emailPassword`, `2fa`, `cookie`, hoặc trường tùy chỉnh.
>      - `publicMetadata` (thông tin công khai — khách xem trước khi mua): `followerCount`, `videoCount`, `niche`, `engagementRate`, ...
>      - `costPrice` (giá vốn): map từ 1 cột trong file, hoặc không map và nhập 1 giá vốn chung cho cả lô.
>      - `ignore`: bỏ qua cột thừa.
>   3. **Lưu mẫu cấu hình (`Preset/Template`):** lưu cấu hình delimiter + mapping cột theo tên nguồn hàng (vd: `"Nguồn A: user|pass|mail|2fa"`) để lần sau chọn là tự khớp.
>   4. **2 ràng buộc an toàn bắt buộc:** phân tách cứng `payload` (mã hóa) vs `publicMetadata` (công khai) ngay tại bước map (`BIZ-09`, `BIZ-TIKTOK-02`); kiểm tra lệch số cột trước khi lưu và đánh dấu đỏ các dòng lệch ở bước preview để admin sửa hoặc bỏ qua.

Nguồn: [POST /admin/inventory-items](contracts/inventory/POST_admin_inventory_items.md),
[GET /admin/inventory-items](contracts/inventory/GET_admin_inventory_items.md),
[GET /admin/inventory-items/{id}](contracts/inventory/GET_admin_inventory_items_id.md),
[PATCH /admin/inventory-items/{id}](contracts/inventory/PATCH_admin_inventory_items_id.md),
`US-ADM-02`, [BIZ-09](../000-foundation/contracts/rule-business.md).

**Why this priority**: Không có hàng trong kho thì không có gì để bán; payload là dữ liệu nhạy cảm.

**Independent Test**: Chạy `src/modules/inventory/services/inventory.service.spec.ts`; kiểm
tra response list/detail không có `payload`/`encryptedPayload`; thử chuyển `SOLD` về
`AVAILABLE` phải bị từ chối.

**Acceptance Scenarios**:

1. **Given** admin gửi `productId`, `price` và `payload` object, **When** `POST`, **Then**
   tài khoản lưu đúng Kho và giá; payload được mã hoá trước khi lưu và response chỉ trả metadata đã loại payload.
2. **Given** item `SOLD`, **When** admin cố chuyển về `AVAILABLE`, **Then** bị từ chối.
3. **Given** chuyển trạng thái hợp lệ (`AVAILABLE -> RESERVED -> SOLD`, `AVAILABLE/RESERVED
   -> VOID`), **When** admin `PATCH`, **Then** cập nhật và ghi audit.

---

### Edge Cases

- Thêm vào giỏ tài khoản đã có: trả `200`, không tạo dòng trùng.
- Giỏ chứa tài khoản không còn đang bán hoặc Kho ngừng bán: `GET /cart` vẫn trả dòng đó với
  `isPurchasable = false`; checkout từ chối với `400 INVENTORY_NOT_AVAILABLE`, không cấp tài
  khoản khác thay thế.
- Checkout với `cartId` không thuộc account hiện tại: bị từ chối.
- Hai checkout đồng thời cùng tranh item tồn kho cuối: một thành công, một lỗi xung đột
  (`409 CONCURRENT_MODIFICATION` hoặc lỗi chuyên biệt).
- Replay checkout/refund/deposit cùng `Idempotency-Key` khác body: `409 IDEMPOTENCY_CONFLICT`.
- Khách chuyển khoản khác số yêu cầu: cộng số tiền thực nhận, lưu `requestedAmount` (`DEP-05`).
- Chuyển sau khi QR hết hạn: vẫn cộng (`DEP-06`).
- Giao dịch ngân hàng không có mã `MMO` (tiền cá nhân): `IGNORED`, không cộng ví ai (`DEP-08`).
- SePay không gửi được tới URL `http://`; bắt buộc HTTPS cho webhook.
- Callback payment provider chung (`/callbacks/payment-providers/SEPAY`) bị từ chối
  `400 UNSUPPORTED_PROVIDER`; SePay chỉ đi qua webhook riêng.
- `PATCH` inventory có thể sửa `payload` của hàng đã bán: source chưa chặn. Từ spec 008, đổi `productId`/`price` của tài khoản `RESERVED`/`SOLD` bị chặn bằng `409 CONFLICT`.
  `[NEEDS CLARIFICATION: cần giới hạn sửa hàng đã giao (SOLD) và test đồng thời theo workflow kho.]`
- `POST /deposits` có hai mô tả: phần thân file là mẫu cũ (`amount`, `provider`, `returnUrl?`)
  còn ghi chú cập nhật 23/10/2026 nói body chỉ còn `amount`.
  `[NEEDS CLARIFICATION: hợp đồng chuẩn là sepay-deposit-api.md; có nên dọn phần mẫu cũ trong POST_deposits.md không?]`
- `sepay-deposit-api.md` mô tả các endpoint admin (`payment-webhook-events`, `resolve`,
  `payments/sepay/sync`, `wallets/reconciliation`) và `GET /deposits/config`, `GET /deposits`,
  `GET /deposits/:id` nhưng chưa có file endpoint riêng theo 10 mục chuẩn.
  `[NEEDS CLARIFICATION: có cần tách thành file contract riêng cho từng endpoint này không?]`
- Voucher dùng chung `US-USR-13` cho cả phía khách (validate) và phía admin (CRUD); nguồn
  không có user story admin riêng cho voucher.
  `[NEEDS CLARIFICATION: voucher admin có cần US-ADM riêng không?]`
- Nhiều file endpoint dùng chung một khối "Ràng buộc nghiệp vụ" (ví dụ file voucher CRUD lặp
  lại quy tắc checkout), nên không phải mọi ràng buộc đều áp dụng cho từng endpoint.

## Requirements *(mandatory)*

### Functional Requirements

**Shopping**

- **FR-001**: Cart item PHẢI trỏ tới `InventoryItem` (một dòng giỏ là một tài khoản), không có
  `quantity`, không trùng tài khoản trong cùng cart; thêm lại là idempotent (`200`). Nguồn:
  [POST /cart/items](contracts/shopping/POST_cart_items.md); hợp đồng theo
  [spec 008](../008-remove-product-variant/spec.md) (đã bỏ `PATCH /cart/items/{id}`).
- **FR-002**: `GET /cart` PHẢI trả cart hiện tại với mỗi dòng là một tài khoản kèm giá hiện
  tại và cờ `isPurchasable`. Nguồn: [GET /cart](contracts/shopping/GET_cart.md).
- **FR-003**: Favorite PHẢI unique theo `(accountId, productId)`; thêm/xoá/liệt kê chỉ trong
  phạm vi tài khoản hiện tại. Nguồn: [POST /favorites](contracts/shopping/POST_favorites.md),
  [DELETE /favorites/{productId}](contracts/shopping/DELETE_favorites_product_id.md),
  [GET /favorites](contracts/shopping/GET_favorites.md).
- **FR-004**: Product view PHẢI gắn với account hoặc anonymous `sessionId`; Auth là
  `Public/User`. Nguồn: [POST /product-views](contracts/shopping/POST_product_views.md).
- **FR-005**: Mọi endpoint shopping (trừ product-views) yêu cầu `User` và chỉ trả dữ liệu
  thuộc quyền của caller. Nguồn: [DELETE /cart/items/{id}](contracts/shopping/DELETE_cart_items_id.md).

**Commerce**

- **FR-006**: Checkout PHẢI lock wallet và đúng các tài khoản trong giỏ (không thay thế bằng tài
  khoản khác; không còn bán → `400 INVENTORY_NOT_AVAILABLE`), snapshot giá/bảo hành, áp voucher qua
  `VoucherRedemption`, ghi ledger và chống bán trùng trong cùng một transaction. Nguồn:
  [POST /checkout](contracts/commerce/POST_checkout.md), `BIZ-10`, `BIZ-11`.
- **FR-007**: Checkout PHẢI yêu cầu header `Idempotency-Key`; replay hợp lệ trả lại resource
  đã tạo. Nguồn: [POST /checkout](contracts/commerce/POST_checkout.md).
- **FR-008**: Checkout KHÔNG nhận `sellerId`, `sellerCode` hoặc giá cuối từ frontend; tính
  giá từ giá từng tài khoản (`InventoryItem.price`), không gọi Price Engine, hiện chỉ giao `AUTO`; account lấy từ token.
  Nguồn: [POST /checkout](contracts/commerce/POST_checkout.md),
  [API shop một chủ](../004-single-owner-shop/contracts/api-single-owner-shop.md).
- **FR-009**: Voucher PHẢI active, trong thời gian hiệu lực, đạt minimum amount, còn global
  limit và per-account limit. Nguồn: [POST /vouchers/validate](contracts/commerce/POST_vouchers_validate.md).
- **FR-010**: `GET /orders` và `GET /orders/{id}` PHẢI chỉ trả đơn thuộc user hiện tại, gồm
  payment, item đã mua và payload giao hàng theo quyền sở hữu. Nguồn:
  [GET /orders](contracts/commerce/GET_orders.md), [GET /orders/{id}](contracts/commerce/GET_orders_id.md).
- **FR-011**: Admin PHẢI tìm/lọc đơn toàn hệ thống, xem chi tiết kèm ledger và fulfillment
  state. Nguồn: [GET /admin/orders](contracts/commerce/GET_admin_orders.md),
  [GET /admin/orders/{id}](contracts/commerce/GET_admin_orders_id.md).
- **FR-012**: Đổi trạng thái đơn PHẢI theo transition hợp lệ và có audit. Nguồn:
  [PATCH /admin/orders/{id}/status](contracts/commerce/PATCH_admin_orders_id_status.md).
- **FR-013**: Refund PHẢI idempotent, cập nhật payment/order status, bắt buộc `reason`,
  `bankReference`, `Idempotency-Key` và có audit. Với mọi phương thức thanh toán, refund chỉ
  ghi nhận khoản admin đã chuyển khoản và KHÔNG tạo `WalletTransaction`. Nguồn:
  [POST /admin/orders/{id}/refund](contracts/commerce/POST_admin_orders_id_refund.md).
- **FR-014**: Admin CRUD voucher (`code`, `discountType`, `discountValue`, `startsAt`,
  `endsAt`, `minOrderAmount?`, `usageLimit?`, `perAccountLimit?`, `active`); xoá là soft
  delete/deactivate. Nguồn: [POST](contracts/commerce/POST_admin_vouchers.md),
  [GET](contracts/commerce/GET_admin_vouchers.md), [GET id](contracts/commerce/GET_admin_vouchers_id.md),
  [PATCH](contracts/commerce/PATCH_admin_vouchers_id.md), [DELETE](contracts/commerce/DELETE_admin_vouchers_id.md).

**Finance**

- **FR-015**: Money PHẢI là decimal string, currency mặc định `VND`; mọi thay đổi tiền PHẢI
  ghi `WalletTransaction`, và có audit khi do admin kích hoạt. Nguồn:
  [GET /wallet](contracts/finance/GET_wallet.md),
  [POST /callbacks/payment-providers/{provider}](contracts/finance/POST_callbacks_payment_provider.md).
- **FR-016**: Khách PHẢI xem được số dư ví và ledger của chính mình (có `balanceBefore`,
  `balanceAfter`, `ledgerSeq`). Nguồn: [GET /wallet-transactions](contracts/finance/GET_wallet_transactions.md),
  [sepay-deposit-api](contracts/finance/sepay-deposit-api.md).
- **FR-017**: Admin PHẢI xem được toàn bộ wallet ledger và payment transaction (kèm wallet
  transaction liên quan). Nguồn: [GET /admin/wallet-ledgers](contracts/finance/GET_admin_wallet_ledgers.md),
  [GET /admin/payment-transactions](contracts/finance/GET_admin_payment_transactions.md),
  [chi tiết](contracts/finance/GET_admin_payment_transactions_id.md).
- **FR-018**: Nạp tiền tối thiểu 10.000đ, số nguyên VND, tối đa cấu hình được; mã nạp
  `MMO` + 10 ký tự A-Z0-9 sinh bằng `crypto.randomInt`, unique `merchant_reference`; tối đa
  5 lệnh nạp còn hạn chưa thanh toán (`DEP-01..03`). Nguồn:
  [sepay-deposit.md](../004-single-owner-shop/contracts/business/sepay-deposit.md),
  [sepay-deposit-api](contracts/finance/sepay-deposit-api.md).
- **FR-019**: `POST /deposits` PHẢI yêu cầu `Idempotency-Key`; cùng key + cùng body trả lại
  lệnh cũ, cùng key khác body trả `409 IDEMPOTENCY_CONFLICT` (`DEP-04`). Nguồn:
  [sepay-deposit-api](contracts/finance/sepay-deposit-api.md).
- **FR-020**: Webhook SePay PHẢI xác thực `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`
  (không dùng JWT), luôn trả `200` cho bản gửi lại/cần xem xét, và một giao dịch ngân hàng
  chỉ được cộng một lần (`UNIQUE(provider, provider_event_id)`, khoá event -> payment -> ví,
  ledger `idempotency_key`). Nguồn: [sepay-deposit-api](contracts/finance/sepay-deposit-api.md).
- **FR-021**: Cộng số tiền thực nhận kể cả khác số yêu cầu, và cả khi trễ hạn (`DEP-05`,
  `DEP-06`); trường hợp `NO_CODE`/`UNKNOWN_CODE`/`BELOW_MINIMUM`/`PAYMENT_ALREADY_COMPLETED`/
  `UNKNOWN_BANK_ACCOUNT`/`OUTGOING` không tự cộng, chuyển `NEEDS_REVIEW`/`IGNORED` (`DEP-07`,
  `DEP-08`). Nguồn: [sepay-deposit.md](../004-single-owner-shop/contracts/business/sepay-deposit.md).
- **FR-022**: Admin PHẢI duyệt tay (`CREDIT`/`IGNORE`) với lý do, mỗi sự kiện duyệt một lần,
  có audit; có đồng bộ SePay theo `sinceHours` và API đối soát ví. Nguồn:
  [sepay-deposit-api](contracts/finance/sepay-deposit-api.md) (mục Admin).
- **FR-023**: Payment callback chung PHẢI verify signature/timestamp/idempotency; callback
  lặp không cộng tiền lần hai. Nguồn:
  [POST /callbacks/payment-providers/{provider}](contracts/finance/POST_callbacks_payment_provider.md).
- **FR-024**: Ledger `WalletTransaction` PHẢI append-only, đúng toán học
  (`CREDIT: after = before + amount`, `DEBIT: after = before - amount`), `balance >= 0`.
  Nguồn: [sepay-deposit.md](../004-single-owner-shop/contracts/business/sepay-deposit.md) mục 3,
  [BIZ-14..15](../000-foundation/contracts/rule-business.md).

**Inventory**

- **FR-025**: Kho là kho chung của shop, **chỉ chứa sản phẩm TikTok** (không chứa Buff tương tác); `ADMIN` quản lý, không cần role/hồ sơ seller (`BIZ-UI-03`).
  Nguồn: [GET /admin/inventory-items](contracts/inventory/GET_admin_inventory_items.md).
- **FR-026**: `payload` PHẢI được backend mã hoá; `encryptedPayload`/`payload` KHÔNG xuất
  hiện trong list hay detail. Nguồn: [POST](contracts/inventory/POST_admin_inventory_items.md),
  [GET id](contracts/inventory/GET_admin_inventory_items_id.md), `BIZ-09`.
- **FR-027**: Status transition hợp lệ: `AVAILABLE -> RESERVED -> SOLD`,
  `AVAILABLE/RESERVED -> VOID`; không chuyển `SOLD` về `AVAILABLE`; mỗi thay đổi ghi audit.
  Nguồn: [PATCH /admin/inventory-items/{id}](contracts/inventory/PATCH_admin_inventory_items_id.md).
- **FR-028** *(Cập nhật 15/12/2026 — đã chốt)*: Ngoài nhập lẻ từng item (`POST /admin/inventory-items`), hệ thống PHẢI hỗ trợ **nhập hàng loạt từ file `.txt` (chọn delimiter + tùy chọn dòng tiêu đề) hoặc `.xlsx` (đọc sheet/cột)** cho sản phẩm TikTok với quy trình: Preview 5 dòng đầu + kiểm tra lệch cột (đánh dấu đỏ dòng lỗi để sửa hoặc bỏ qua) → Map từng cột vào 4 nhóm (`payload` mã hóa / `publicMetadata` công khai / `costPrice` hoặc giá vốn chung / `ignore`) → Lưu/chọn **Preset cấu hình nguồn hàng**. Bắt buộc phân tách cứng `payload` và `publicMetadata` trước khi lưu (`BIZ-09`, `BIZ-TIKTOK-02`).

**Chung**

- **FR-029**: Mọi endpoint dùng envelope `{ success, data, message, errorCode }` (trừ webhook
  SePay), phân trang `page`/`pageSize` -> `items,total,page,pageSize,totalPages`. Nguồn:
  [API conventions](../000-foundation/contracts/api-conventions.md).
- **FR-030**: Endpoint ghi nhiều bảng hoặc đụng ví/kho/voucher/đơn PHẢI chạy trong transaction;
  xung đột trả `409 CONCURRENT_MODIFICATION` hoặc lỗi chuyên biệt. Nguồn:
  [API conventions](../000-foundation/contracts/api-conventions.md).

### Key Entities

- **Cart / CartItem**: giỏ của account; item trỏ `InventoryItem`, unique theo
  `(cartId, inventoryItemId)`, không có `quantity`. Code: `src/modules/shopping/entities/`.
- **Favorite**: unique `(accountId, productId)`. **ProductView**: lượt xem theo account hoặc `sessionId`.
- **Order / OrderItem**: đơn và dòng hàng, snapshot giá/bảo hành. Code: `src/modules/commerce/entities/`.
- **Voucher / VoucherRedemption**: mã giảm giá và lịch sử dùng.
- **Wallet / WalletTransaction**: ví VND và ledger append-only. **PaymentTransaction**:
  lệnh nạp/hoàn. **PaymentWebhookEvent**: sự kiện ngân hàng nhận từ SePay (trace). Code:
  `src/modules/finance/entities/`.
- **InventoryItem**: hàng số với `encryptedPayload`, status `AVAILABLE/RESERVED/SOLD/VOID`.
  Code: `src/modules/inventory/entities/inventory-item.entity.ts`.

Mô tả chi tiết thực thể và enum: [entities](../000-foundation/contracts/entities.md).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Hai checkout đồng thời tranh item cuối: đúng một thành công, ví không bao giờ âm.
- **SC-002**: Replay checkout/refund/deposit cùng `Idempotency-Key` không tạo thêm đơn,
  ledger hay lệnh nạp.
- **SC-003**: Một giao dịch SePay gửi lại hoặc webhook + sync chạy đồng thời chỉ cộng ví đúng một lần.
- **SC-004**: Không response nào của shopping/commerce/finance/inventory chứa `payload`/
  `encryptedPayload` của người khác hoặc trong list kho.
- **SC-005**: Khách không đọc/sửa được cart, đơn, ví, ledger, lệnh nạp của khách khác.
- **SC-006**: Số dư ví bằng tổng ledger; API đối soát `GET /admin/wallets/reconciliation` trả `ok`.
- **SC-007**: Mỗi hành vi admin thay đổi tiền/đơn/kho (status, refund, resolve sự kiện, sửa
  inventory) đều có audit log.
- **SC-008**: `npm run build`, `npm run lint`, `npm run test` pass cho các module này.
