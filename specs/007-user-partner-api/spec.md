# Đặc tả API Đối tác V1 cho USER được cấp quyền

**Cập nhật:** 17/12/2026 (spec 008: bỏ biến thể, Partner mua theo `inventoryItemId`; triển khai code đang thực hiện). Trước đó 15/12/2026 (Chặng 4 — đồng bộ QĐ 4 & `BIZ-UI-08`)  
**Mã tính năng:** `007-user-partner-api`  
**Trạng thái:** Đã chốt để triển khai BE & FE  
**Phạm vi:** Cấp quyền đối tác theo từng tài khoản `USER`, quản lý `PartnerApiKey` (`expiresAt`, `lastUsedAt`, rotate, revoke, IP whitelist), API đối tác `/api/v1/partner/...` xác thực qua `X-API-Key`, tài liệu OpenAPI `/api/v1/partner/docs`, ghi nhận `partner_request_logs` (không log key), rate limit, `/admin/integrations`, và Partner Portal `/account/api`. **Không triển khai retail sync.**

## Bối cảnh & Quyết định đã chốt (QĐ 4)

- Mỗi đối tác vẫn là một tài khoản `USER` đã xác thực trên hệ thống, sử dụng **chính ví VND nội bộ** và **đúng giá đang bán trên shop** (`InventoryItem.price`, giá riêng của từng tài khoản; không có bảng giá riêng cho đối tác).
- Chỉ tài khoản `USER` được **Admin bật quyền đối tác (`partner_accesses.enabled = true`) và cấp `allowedScopes`** mới có thể tạo key trong Partner Portal và gọi `/api/v1/partner/...`.
- 4 scope chuẩn và duy nhất của Partner API V1:
  - `products:read`: xem danh sách Kho (sản phẩm) TikTok `ACTIVE` kèm giá thấp nhất (`minPrice`), thời hạn bảo hành và số tài khoản sẵn sàng bán (`availableCount`).
  - `inventory:read`: xem danh sách tài khoản TikTok `AVAILABLE` ở dạng công khai (`publicMetadata`, `previewImages`, `price` shop — tuyệt đối không lộ `encryptedPayload` hay `costPrice`).
  - `orders:read`: xem danh sách đơn đối tác, chi tiết đơn và lấy `deliveryPayload` của chính tài khoản sở hữu khi đơn đủ điều kiện bàn giao.
  - `orders:write`: tạo đơn mua tài khoản TikTok tự động bằng ví có `Idempotency-Key`.
- API Key được sinh ngẫu nhiên 32 byte (`mmo_live_<random>`), chỉ lưu SHA-256 (`keyHash`) + `keyPrefix`, hiển thị plaintext **duy nhất 1 lần** khi tạo hoặc rotate; hỗ trợ `expiresAt`, cập nhật `lastUsedAt`, xoay vòng atomic (`rotate`) và thu hồi (`revoke`).
- API đối tác áp dụng rate limit theo cấu hình đối tác (Redis + fallback bộ nhớ), kiểm tra `ipWhitelist` tùy chọn, ghi log mọi request vào `partner_request_logs` (không lưu header `X-API-Key` hay secret/payload) và cung cấp đặc tả OpenAPI 3.0.3 qua `GET /api/v1/partner/docs`.
- Tính năng **retail sync** (`PUT /api/v1/partner/orders/{id}/retail-sale`, bảng `partner_retail_sales`) đã **bị loại bỏ hoàn toàn** khỏi phạm vi triển khai.

## User Stories

### US1 — Quản trị quyền đối tác, API key, log và báo cáo tại `/admin/integrations`
Admin quản lý danh sách tài khoản được cấp quyền Partner API (`allowedScopes`, `rateLimitPerMinute`, `maxActiveKeys`, `ipWhitelist`), giám sát toàn bộ API key và có thể thu hồi khẩn cấp (`ConfirmDialog`), tra cứu `partner_request_logs` không chứa secret, và xem báo cáo đơn/tiền ví đối tác. Mọi thao tác thay đổi quyền hoặc thu hồi key ghi `AdminAuditLog`.

### US2 — Đối tác quản lý API Key, IP Whitelist & Portal tại `/account/api`
`USER` đã được cấp quyền vào `/account/api` (liên kết từ `/account`) để: tạo key theo tập con của `allowedScopes` + tùy chọn `expiresAt`, sao chép secret 1 lần, xoay vòng key (`rotate`), thu hồi key (`revoke`), cấu hình IP whitelist tùy chọn, xem lịch sử đơn & log request của mình, và xem/tải OpenAPI + ví dụ cURL. User chưa được cấp quyền thấy thông báo rõ ràng hướng dẫn liên hệ hỗ trợ (`/tickets`).

### US3 — Hệ thống đối tác gọi `/api/v1/partner/...` mua hàng tự động & bàn giao
Backend đối tác xác thực qua `X-API-Key` để duyệt sản phẩm/kho TikTok (`products:read`, `inventory:read`) với đúng giá bán trên shop, đặt mua đơn hàng trừ ví có `Idempotency-Key` (`orders:write`), đọc danh sách/chi tiết đơn và nhận tài khoản bàn giao (`orders:read`). Giao dịch trừ ví, chốt kho và tạo đơn chạy trọn vẹn trong 1 ACID transaction.

### US4 — Tài liệu OpenAPI V1, bảo mật & vận hành ổn định
`GET /api/v1/partner/docs` trả đặc tả OpenAPI 3.0.3 thống nhất 100% với DTO/endpoint thực tế; `LoggingInterceptor` và `redactSecrets` che sạch `x-api-key`, `keyHash`, `plainKey`, `encryptedPayload`, `deliveryPayload`; rate limiter trả `429 RATE_LIMITED` kèm `Retry-After`.

## Yêu cầu chức năng chính

- **FR-001 (Admin Access Control):** Admin bật/tắt quyền đối tác, chọn tối đa 4 scope (`products:read`, `inventory:read`, `orders:read`, `orders:write`), `rateLimitPerMinute`, `maxActiveKeys`, `ipWhitelist` và `note` cho từng `USER`. Bị tắt quyền thì toàn bộ key của user lập tức bị từ chối ở API đối tác và Portal.
- **FR-002 (Key Lifecycle):** Tạo mới & rotate trả `apiKey` duy nhất 1 lần kèm `Cache-Control: no-store`. Key không lưu plaintext. Hỗ trợ `expiresAt` (> thời điểm hiện tại) và cập nhật `lastUsedAt` (throttle tối thiểu 60 giây).
- **FR-003 (Guard & IP & Rate Limit):** `PartnerApiKeyGuard` kiểm tra `X-API-Key` -> tra `keyHash` -> kiểm tra key chưa revoke, chưa hết hạn, account `ACTIVE`, `partner_accesses.enabled = true`, khớp `ipWhitelist` (nếu danh sách khác rỗng), scope nằm trong `key.scopes ∩ access.allowedScopes`, và vượt rate limit trả `429` + `Retry-After`.
- **FR-004 (TikTok-Only Catalog/Inventory):** `GET /api/v1/partner/products` và `GET /api/v1/partner/inventory` chỉ trả Kho `ACTIVE` không bắt đầu bằng `buff-` và tài khoản `AVAILABLE` có `price > 0`, dùng đúng `InventoryItem.price` trên shop, tuyệt đối không trả `costPrice` hay `encryptedPayload`.
- **FR-005 (ACID Wallet Checkout & Idempotency):** `POST /api/v1/partner/orders` bắt buộc `Idempotency-Key` (>= 8 ký tự). Thực hiện `IdempotencyService.begin` với `scope = 'partner-checkout:' + accountId`, khóa `Account -> PartnerAccess -> PartnerApiKey`, khóa `InventoryItem` (`pessimistic_write`), kiểm tra Kho `ACTIVE` + không phải `buff-*` + tài khoản `AVAILABLE` + `price > 0` (body chỉ nhận `{ inventoryItemId, partnerReference? }`, spec 008), tạo `Order` (`COMPLETED`, `PAID`, `WALLET`, `idempotencyKey = null`) + `OrderItem`, gọi `FinanceService.debit` trừ ví đúng `InventoryItem.price`, hoàn tất idempotency chỉ lưu metadata an toàn.
- **FR-006 (Delivery & Request Logs):** `GET /api/v1/partner/orders/{id}/delivery` chỉ giải mã trả payload cho chủ sở hữu khi `paymentStatus === PAID` và `status ∈ {COMPLETED, PARTIALLY_REFUNDED}`. `PartnerRequestLogInterceptor` ghi `partner_request_logs` không chứa header/key/body/payload.
- **FR-007 (Frontend Admin & User Portal):** `/admin/integrations` chuyển hoàn toàn sang quản lý Partner API (`Đối tác & Quyền`, `API Keys`, `Nhật ký Request`, `Báo cáo doanh thu`); Portal người dùng đặt tại `/account/api`.

## Tiêu chí nghiệm thu (Success Criteria)

- **SC-001:** Key tạo/rotate trả plaintext 1 lần, chỉ lưu `keyHash`, user chưa được Admin bật quyền không tạo được key (`403`), key revoke/hết hạn/sai IP/thiếu scope bị chặn đúng mã HTTP (`401`/`403`).
- **SC-002:** Checkout đối tác trừ ví đúng giá shop, khóa bi quan chống bán trùng 1 `InventoryItem`, replay `Idempotency-Key` không trừ tiền lần 2, `buff-*` bị chặn.
- **SC-003:** `partner_request_logs` & `redactSecrets` không bao giờ ghi secret `X-API-Key` hoặc `deliveryPayload`.
- **SC-004:** `GET /api/v1/partner/docs` trả OpenAPI 3.0.3 khớp thực tế; không có endpoint hay bảng retail sync.
- **SC-005:** BE `npm run build`, `npm run lint`, `npm test`, migration `up/down/up` trên `NODE_ENV=test`, FE `pnpm lint` & `pnpm build` đều pass.
