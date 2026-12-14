# Hợp đồng API: Trang quản trị toàn quyền cho chủ shop

Ngày: **05/12/2026**. Đây là **chỉ mục hợp đồng** cho endpoint mới và endpoint thay đổi của
[spec 005](../spec.md). Mỗi endpoint mới sẽ có thêm file 10 mục riêng khi triển khai (Hiến pháp mục VI);
file này chốt đường dẫn, quyền, trường dữ liệu, mã lỗi để FE và BE thống nhất trước khi code.

Chưa endpoint nào dưới đây đã được triển khai hay chạy thử. Quy ước chung theo
[api-conventions](../../000-foundation/contracts/api-conventions.md). Quyết định còn mở ghi ở mục
"Phụ thuộc quyết định" của [plan](../plan.md).

## 1. Quy ước chung

| Mục | Giá trị |
| :-- | :-- |
| Base URL | `/api/v1` (controller `v1/...`, prefix `api` toàn cục) |
| Auth `ADMIN` | `Authorization: Bearer <accessToken>`; guest `401 UNAUTHORIZED`, `USER` `403 FORBIDDEN` |
| Auth `USER` | Bearer token; chỉ thao tác trên dữ liệu của chính mình |
| Auth `Public` | Không cần token |
| Envelope | `{ "success": true, "data": {}, "message": "OK", "errorCode": null }` |
| List | `data = { items, total, page, pageSize, totalPages }`; query `page >= 1`, `pageSize` mặc định 20, tối đa 100 |
| Tiền | decimal string tương thích `numeric(19,4)`, ví dụ `"50000.0000"`; tiền tệ ví luôn `VND` |
| Thời gian | ISO 8601 (UTC) |
| UUID | string UUID |
| Idempotency | Header `Idempotency-Key` (1..100 ký tự) **bắt buộc** cho endpoint ghi tiền; lặp cùng key và payload trả kết quả cũ (HTTP như lần đầu); cùng key khác payload trả `409 IDEMPOTENCY_CONFLICT` |
| Audit | Mọi thao tác ghi của admin ghi `AdminAuditLog`; secret và payload nhạy cảm che thành `[REDACTED]` |
| Chặn chung | Mọi route công khai có thể trả `403 IP_BLOCKED` (US7) và `503 MAINTENANCE` (US4) |

### Mã lỗi dùng trong mảng này

| Mã | HTTP | Khi nào | Story |
| :-- | :-- | :-- | :-- |
| `VALIDATION_ERROR` | 422 | Dữ liệu sai định dạng hoặc ngoài khoảng | tất cả |
| `UNAUTHORIZED` / `FORBIDDEN` | 401 / 403 | Thiếu token / không đủ quyền | tất cả |
| `NOT_FOUND` | 404 | Không có tài nguyên | tất cả |
| `CONFLICT` | 409 | Trùng khoá, trạng thái đã xử lý, xoá khi còn phụ thuộc | tất cả |
| `INSUFFICIENT_FUNDS` | 422 | Trừ vượt số dư | US2, US12 |
| `IDEMPOTENCY_CONFLICT` | 409 | Cùng key khác payload | US2, US6, US12 |
| `MAINTENANCE` | 503 | Bảo trì bật | US4 |
| `PURCHASE_COOLDOWN` | 429 | Mua lại trong thời gian chờ | US4 |
| `PURCHASE_QUANTITY_OUT_OF_RANGE` | 422 | Số lượng ngoài `[min, max]` | US9 |
| `PAYMENT_METHOD_DISABLED` | 403 | Phương thức nạp bị tắt | US6 |
| `IP_BLOCKED` | 403 | IP bị chặn | US7 |
| `SMTP_NOT_CONFIGURED` | 409 | Thiếu cấu hình SMTP khi bắt đầu chiến dịch | US13 |

Ghi chú: mã thiếu tiền hiện có trong code là `INSUFFICIENT_BALANCE` (HTTP 400) ở
`FinanceService.moveBalance`. Endpoint mới của mảng này dùng `INSUFFICIENT_FUNDS` như spec; việc thống
nhất lại cho checkout cũ chờ quyết định A trong plan.

## 2. Mục lục endpoint

Cột "Loại": **Mới** hoặc **Thay đổi** (kèm link hợp đồng hiện có).

| ID | Method | Path | Auth | Loại | Story | FR |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| E01 | GET | `/admin/dashboard/overview` | ADMIN | Thay đổi | US1 | FR-006, FR-007 |
| E02 | POST | `/admin/inventory-items` | ADMIN | Thay đổi | US1 | FR-004 |
| E03 | PATCH | `/admin/inventory-items/:id` | ADMIN | Thay đổi | US1 | FR-004 |
| E02b | POST | `/admin/inventory-items/bulk` | ADMIN | Mới | US1 | FR-004 |
| E04 | POST | `/admin/accounts/:id/balance-adjustments` | ADMIN | Mới | US2 | FR-008..011 |
| E05 | GET | `/admin/wallet-ledgers` | ADMIN | Thay đổi | US2 | FR-009 |
| E06 | GET | `/admin/activity-logs` | ADMIN | Mới | US3 | FR-012..014 |
| E07 | GET | `/admin/settings/:group` | ADMIN | Mới | US4 | FR-015, FR-020 |
| E08 | PUT | `/admin/settings/:group` | ADMIN | Mới | US4 | FR-015..020 |
| E09 | GET | `/site/public-config` | Public | Mới | US4, US14 | FR-021, FR-059..061 |
| E10 | GET | `/site/pages/:slug` | Public | Mới | US4 | FR-021 |
| E11 | POST | `/checkout` | USER | Thay đổi | US4, US9 | FR-017, FR-018, FR-044 |
| E12 | GET | `/admin/accounts` | ADMIN | Thay đổi | US5 | FR-022 |
| E13 | POST | `/admin/accounts/:id/revoke-sessions` | ADMIN | Mới | US5 | FR-023 |
| E14 | PATCH | `/admin/accounts/:id` | ADMIN | Thay đổi | US5 | FR-025 |
| E15 | DELETE | `/admin/accounts/:id` | ADMIN | Thay đổi | US5 | FR-025 |
| E16 | POST | `/deposits/manual` | USER | Mới | US6 | FR-026, FR-032 |
| E17 | GET | `/deposits/manual` | USER | Mới | US6 | FR-026 |
| E18 | GET | `/deposits/config` | USER | Thay đổi | US6, US8 | FR-030, FR-031 |
| E19 | POST | `/deposits` | USER | Thay đổi | US6, US8 | FR-030, FR-039 |
| E20 | GET | `/admin/manual-deposits` | ADMIN | Mới | US6 | FR-029 |
| E21 | GET | `/admin/manual-deposits/:id` | ADMIN | Mới | US6 | FR-029 |
| E22 | POST | `/admin/manual-deposits/:id/approve` | ADMIN | Mới | US6 | FR-027 |
| E23 | POST | `/admin/manual-deposits/:id/reject` | ADMIN | Mới | US6 | FR-028 |
| E24 | GET | `/admin/payment-methods` | ADMIN | Mới | US6 | FR-030, FR-031 |
| E25 | PUT | `/admin/payment-methods/:method` | ADMIN | Mới | US6 | FR-030, FR-031 |
| E26 | GET | `/admin/blocked-ips` | ADMIN | Mới | US7 | FR-033 |
| E27 | POST | `/admin/blocked-ips` | ADMIN | Mới | US7 | FR-033 |
| E28 | DELETE | `/admin/blocked-ips/:id` | ADMIN | Mới | US7 | FR-033 |
| E29 | POST | `/admin/blocked-ips/bulk-delete` | ADMIN | Mới | US7 | FR-033 |
| E30 | POST | `/auth/login` | Public | Thay đổi | US7 | FR-034..037 |
| E31 | GET | `/admin/deposit-promotions` | ADMIN | Mới | US8 | FR-038 |
| E32 | POST | `/admin/deposit-promotions` | ADMIN | Mới | US8 | FR-038 |
| E33 | PATCH | `/admin/deposit-promotions/:id` | ADMIN | Mới | US8 | FR-038 |
| E34 | DELETE | `/admin/deposit-promotions/:id` | ADMIN | Mới | US8 | FR-038 |
| E35 | POST | `/admin/inventory-items/bulk-delete` | ADMIN | Mới | US9 | FR-041 |
| E36 | POST | `/admin/inventory-items/bulk-move` | ADMIN | Mới | US9 | FR-042 |
| E37 | GET | `/admin/inventory-items/export` | ADMIN | Mới | US9 | FR-043 |
| E38 | GET | `/admin/products/export` | ADMIN | Mới | US9 | FR-046 |
| E39 | POST | `/admin/products` | ADMIN | Thay đổi | US9 | FR-044, FR-045 |
| E40 | PATCH | `/admin/products/:id` | ADMIN | Thay đổi | US9 | FR-044, FR-045 |
| E41 | GET | `/admin/reports/top-products` | ADMIN | Mới | US10 | FR-047 |
| E42 | GET | `/admin/jobs` | ADMIN | Mới | US10 | FR-048 |
| E43 | GET | `/admin/blog-posts` | ADMIN | Mới | US11 | FR-049 |
| E44 | POST | `/admin/blog-posts` | ADMIN | Mới | US11 | FR-049 |
| E45 | GET | `/admin/blog-posts/:id` | ADMIN | Mới | US11 | FR-049 |
| E46 | PATCH | `/admin/blog-posts/:id` | ADMIN | Mới | US11 | FR-049 |
| E47 | DELETE | `/admin/blog-posts/:id` | ADMIN | Mới | US11 | FR-049 |
| E48 | GET | `/admin/blog-categories` | ADMIN | Mới | US11 | FR-049 |
| E49 | POST | `/admin/blog-categories` | ADMIN | Mới | US11 | FR-049 |
| E50 | PATCH | `/admin/blog-categories/:id` | ADMIN | Mới | US11 | FR-049 |
| E51 | DELETE | `/admin/blog-categories/:id` | ADMIN | Mới | US11 | FR-049 |
| E52 | GET | `/blog/posts` | Public | Mới | US11 | FR-050 |
| E53 | GET | `/blog/posts/:slug` | Public | Mới | US11 | FR-050 |
| E54 | GET | `/blog/categories` | Public | Mới | US11 | FR-050 |
| E55 | POST | `/blog/posts/:slug/view` | Public | Mới | US11 | FR-050 |
| E56 | POST | `/auth/register` | Public | Thay đổi | US12 | FR-051 |
| E57 | POST | `/affiliate/clicks` | Public | Mới | US12 | FR-051 |
| E58 | GET | `/affiliate/me` | USER | Mới | US12 | FR-051, FR-052 |
| E59 | GET | `/affiliate/commissions` | USER | Mới | US12 | FR-053 |
| E60 | POST | `/affiliate/withdrawals` | USER | Mới | US12 | FR-054 |
| E61 | GET | `/affiliate/withdrawals` | USER | Mới | US12 | FR-054 |
| E62 | GET | `/admin/affiliate/links` | ADMIN | Mới | US12 | FR-051 |
| E63 | GET | `/admin/affiliate/commissions` | ADMIN | Mới | US12 | FR-053 |
| E64 | GET | `/admin/affiliate/withdrawals` | ADMIN | Mới | US12 | FR-054 |
| E65 | POST | `/admin/affiliate/withdrawals/:id/approve` | ADMIN | Mới | US12 | FR-054 |
| E66 | POST | `/admin/affiliate/withdrawals/:id/reject` | ADMIN | Mới | US12 | FR-054 |
| E67 | GET | `/admin/email-campaigns` | ADMIN | Mới | US13 | FR-056 |
| E68 | POST | `/admin/email-campaigns` | ADMIN | Mới | US13 | FR-056 |
| E69 | GET | `/admin/email-campaigns/:id` | ADMIN | Mới | US13 | FR-057 |
| E70 | PATCH | `/admin/email-campaigns/:id` | ADMIN | Mới | US13 | FR-056 |
| E71 | DELETE | `/admin/email-campaigns/:id` | ADMIN | Mới | US13 | FR-056 |
| E72 | POST | `/admin/email-campaigns/:id/start` | ADMIN | Mới | US13 | FR-056..058 |
| E73 | PATCH | `/me/email-preferences` | USER | Mới | US13 | FR-058 |
| E74 | GET | `/admin/currencies` | ADMIN | Mới | US14 | FR-059 |
| E75 | POST | `/admin/currencies` | ADMIN | Mới | US14 | FR-059 |
| E76 | PATCH | `/admin/currencies/:id` | ADMIN | Mới | US14 | FR-059 |
| E77 | DELETE | `/admin/currencies/:id` | ADMIN | Mới | US14 | FR-059 |
| E78 | GET | `/admin/languages` | ADMIN | Mới | US14 | FR-060 |
| E79 | POST | `/admin/languages` | ADMIN | Mới | US14 | FR-060 |
| E80 | PATCH | `/admin/languages/:id` | ADMIN | Mới | US14 | FR-060 |
| E81 | DELETE | `/admin/languages/:id` | ADMIN | Mới | US14 | FR-060 |

**Tổng cộng 81 endpoint: 67 mới, 14 thay đổi.** Mọi path trong bảng ghi sau tiền tố `/api/v1`. E73 và
các endpoint khách của affiliate/nạp thủ công là hệ quả của spec, chưa được liệt kê rõ trong FR (E73 chờ
quyết định H).

---

## 3. Chi tiết theo user story

Quy ước viết gọn: trường có dấu `?` là tuỳ chọn. Mọi endpoint `ADMIN` có thêm lỗi 401/403. Danh sách `list`
nhận `page`, `pageSize` và trả `items, total, page, pageSize, totalPages`.

### US1 - Dashboard và giá vốn

**E01 `GET /admin/dashboard/overview`** (Thay đổi)
Hợp đồng hiện có: [GET_admin_dashboard_overview.md](../../003-platform/contracts/system/GET_admin_dashboard_overview.md).
Giữ nguyên khối `overview.last24Hours`, `last30Days`, `current`; **thêm** (chờ quyết định B):

```json
{
  "overview": {
    "periods": {
      "today": { "newMembers": 1, "orders": 2, "revenue": "100000.0000", "cost": "60000.0000", "profit": "40000.0000", "costMissing": false },
      "week": {}, "month": {}, "all": {}
    },
    "recentOrders": [{ "id": "uuid", "orderNumber": "string", "totalAmount": "100000.0000", "status": "COMPLETED", "placedAt": "iso" }],
    "recentDeposits": [{ "id": "uuid", "accountId": "uuid", "amount": "200000.0000", "status": "SUCCEEDED", "createdAt": "iso" }]
  }
}
```

- Query mới `?timezone=` (mặc định `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai; chờ quyết định #3).
- `revenue` là doanh thu đơn đã thanh toán, `cost = sum(order_items.total_cost)` theo snapshot, `profit = revenue - cost`. Đơn hoàn: chờ quyết định #2. `costMissing = true` khi có dòng đơn thiếu giá vốn.
- `recentOrders`, `recentDeposits` mỗi danh sách 10 phần tử mới nhất.
- Lỗi: 401, 403.

**E02 `POST /admin/inventory-items`**, **E03 `PATCH /admin/inventory-items/:id`** (Thay đổi)
Thêm trường `costPrice?: string | null` (decimal string `>= 0`, tối đa 4 chữ số thập phân; bỏ trống khi tạo là `null`, nghĩa là chưa biết giá vốn); response admin trả `costPrice`. API công khai và giỏ hàng **không** trả `costPrice`. Lỗi: 422 khi `costPrice` âm hoặc sai định dạng.

**E02b `POST /admin/inventory-items/bulk`** (Mới): nhập nhiều nick cùng biến thể với một `costPrice` chung cho cả lô, trong một transaction (một nick lỗi thì không tạo nick nào). Hợp đồng chi tiết viết ở T026.

### US2 - Điều chỉnh số dư

**E04 `POST /admin/accounts/:id/balance-adjustments`**
Header: `Idempotency-Key` (bắt buộc).

| Trường | Kiểu | Validation |
| :-- | :-- | :-- |
| `direction` | `CREDIT` \| `DEBIT` | bắt buộc |
| `amount` | decimal string | `> 0`, tối đa 4 chữ số thập phân |
| `reason` | string | bắt buộc, 5..500 ký tự |

Response `201`:

```json
{ "adjustment": { "ledgerId": "uuid", "accountId": "uuid", "direction": "CREDIT", "amount": "50000.0000", "balanceBefore": "100000.0000", "balanceAfter": "150000.0000", "reason": "string", "adminId": "uuid", "createdAt": "iso" } }
```

Lỗi: 404 (không có tài khoản), 422 `VALIDATION_ERROR`, 422 `INSUFFICIENT_FUNDS`, 409 `IDEMPOTENCY_CONFLICT`.
Ràng buộc: một transaction, khoá dòng ví, đúng một dòng ledger `purpose = ADMIN_ADJUSTMENT`, một audit log.
Lặp cùng key và payload trả kết quả cũ. Không có endpoint sửa hay xoá ledger (FR-011).

**E05 `GET /admin/wallet-ledgers`** (Thay đổi, hợp đồng hiện có trong [002](../../002-shopping-commerce-finance/contracts))
Thêm vào mỗi dòng: `purpose`, `reason?`, `createdByAccountId?`, `refType?`, `refId?`; thêm query `purpose?`. Không lộ dữ liệu nhạy cảm.

### US3 - Nhật ký hoạt động

**E06 `GET /admin/activity-logs`**

| Query | Kiểu | Ghi chú |
| :-- | :-- | :-- |
| `accountId?` | UUID | |
| `action?` | enum | `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `PURCHASE`, `DEPOSIT`, `PASSWORD_CHANGED`, `PROFILE_UPDATED`, `IP_AUTO_BLOCKED`, `ACCOUNT_AUTO_LOCKED` |
| `ip?` | string | khớp đúng IP |
| `from?`, `to?` | ISO 8601 | `to > from` |
| `page`, `pageSize` | int | |

Response item: `{ id, accountId|null, action, ipAddress, userAgent, refType|null, refId|null, createdAt }`, mới nhất trước.
Không chứa mật khẩu, token, payload hàng số. Không có endpoint sửa/xoá. Chính sách giữ log chờ quyết định #9.

### US4 - Cài đặt hệ thống

**E07 `GET /admin/settings/:group`**, **E08 `PUT /admin/settings/:group`**
`group` thuộc: `general`, `maintenance`, `purchase`, `tax`, `notice`, `content`, `smtp`, `telegram`; các nhóm
dưới đây do story khác dùng chung endpoint này (chờ quyết định F): `payment` (US6), `security` (US7),
`affiliate` (US12), `branding` (US14). `PUT` thay toàn bộ nhóm; trường secret bỏ trống nghĩa là giữ nguyên.

| Nhóm | Trường | Validation |
| :-- | :-- | :-- |
| `general` | `siteTitle`, `siteDescription`, `contactEmail`, `hotline`, `address` | độ dài hợp lý, email hợp lệ |
| `maintenance` | `maintenanceMode: boolean`, `message?` | |
| `purchase` | `purchaseCooldownSeconds: int` | 0..3600 |
| `tax` | `vatPercent: decimal` | 0..100, tối đa 2 chữ số thập phân; cách áp chờ #4 |
| `notice` | `bannerText`, `bannerEnabled` | HTML làm sạch |
| `content` | `policyHtml`, `faqHtml`, `contactHtml` | HTML làm sạch |
| `smtp` | `host`, `port`, `username`, `password` (chỉ ghi), `fromEmail`, `secure` | `port` 1..65535 |
| `telegram` | `botToken` (chỉ ghi), `chatId`, `enabled` | |
| `autoRefund` (nằm trong `purchase`) | `autoRefundOnIntegrationError: boolean` | FR-019 |

Response `GET`/`PUT`: `{ "settings": { ...trường, "passwordConfigured": true } }`; secret **không bao giờ**
trả giá trị gốc, chỉ `passwordConfigured` hoặc `botTokenConfigured`. Audit ghi diff đã che. Lỗi: 404 (group lạ), 422.

**E09 `GET /site/public-config`** (Public)
Trả `{ siteTitle, siteDescription, contactEmail, hotline, address, banner, branding?, currencies?, languages?, maintenance: { enabled, message } }`.
Chỉ các khoá đánh dấu công khai; không lộ cài đặt nội bộ. Hoạt động cả khi bảo trì.

**E10 `GET /site/pages/:slug`** (Public)
`slug` thuộc `policy`, `faq`, `contact`. Response `{ slug, title, contentHtml }`. 404 nếu slug lạ.

**E11 `POST /checkout`** (Thay đổi, hợp đồng hiện có trong [002](../../002-shopping-commerce-finance/contracts))
Thêm lỗi: `429 PURCHASE_COOLDOWN` (US4), `422 PURCHASE_QUANTITY_OUT_OF_RANGE` (US9); thêm `VAT` vào giá chờ quyết định #4. Dòng đơn chụp `totalCost` (US1). Không đổi request. `Idempotency-Key` giữ như hiện tại.

**Hành vi toàn cục (không phải endpoint)**: `maintenanceMode = true` làm API công khai trả
`503 MAINTENANCE`, ngoại trừ `/admin/*`, `/auth/login` và webhook thanh toán.

### US5 - Thành viên

**E12 `GET /admin/accounts`** (Thay đổi, hợp đồng hiện có trong [001](../../001-identity-catalog/contracts))
Thêm query `status?` (`ACTIVE`, `INACTIVE`, `SUSPENDED`), `q?` (email, tên, số điện thoại). Thêm vào mỗi dòng:
`walletBalance`, `totalDeposited`, `status`, `lastActiveAt` (nguồn dữ liệu chờ quyết định E), tất cả tiền là decimal string.

**E13 `POST /admin/accounts/:id/revoke-sessions`**
Không có body. Thu hồi mọi `AuthSession` còn hiệu lực của tài khoản; refresh token cũ nhận 401. Response `{ "revokedSessions": 3 }`.
Admin tự thu hồi được, có audit. Lỗi: 404.

**E14 `PATCH /admin/accounts/:id`**, **E15 `DELETE /admin/accounts/:id`** (Thay đổi)
Thêm lỗi `409 CONFLICT` (thông điệp rõ lý do) khi thao tác khoá, xoá hoặc hạ quyền làm hệ thống không còn admin hoạt động (FR-025, liên kết [spec 004](../../004-single-owner-shop/spec.md) FR-023).
Reset 2FA không có endpoint (chờ quyết định #7).

### US6 - Nạp thủ công và phương thức nạp

**E16 `POST /deposits/manual`** (USER)
Header `Idempotency-Key` bắt buộc.

| Trường | Kiểu | Validation |
| :-- | :-- | :-- |
| `amount` | decimal string | trong `[minAmount, maxAmount]` của phương thức `MANUAL` |
| `note?` | string | tối đa 500 ký tự |
| `proofUrl?` | string | URL `https` hợp lệ |

Response `201`: `{ "request": { "id", "amount", "note", "proofUrl", "status": "PENDING", "createdAt" } }`. Không đổi ví.
Lỗi: 403 `PAYMENT_METHOD_DISABLED`, 422, 429 khi đã có 3 yêu cầu `PENDING` (mặc định, chờ #13).

**E17 `GET /deposits/manual`** (USER): danh sách yêu cầu của chính mình, lọc `status?`. Item thêm `reviewReason?`, `reviewedAt?`.

**E18 `GET /deposits/config`** (Thay đổi, hợp đồng hiện có trong [002](../../002-shopping-commerce-finance/contracts))
Trả thêm `methods: [{ code: "SEPAY"|"MANUAL", enabled, minAmount, maxAmount, guideTitle?, guideContent? }]` và `promotionTiers: [{ minAmount, bonusPercent }]` (US8).

**E19 `POST /deposits`** (Thay đổi): thêm lỗi `403 PAYMENT_METHOD_DISABLED` khi SePay tắt. Khi nạp thành công và có mốc khuyến mãi, ghi thêm dòng ledger `DEPOSIT_BONUS` (US8).

**E20 `GET /admin/manual-deposits`**: query `status?`, `accountId?`, `from?`, `to?`. Item: `{ id, accountId, accountEmail, amount, note, proofUrl, status, reviewedBy, reviewReason, ledgerId, createdAt }`.

**E21 `GET /admin/manual-deposits/:id`**: chi tiết một yêu cầu; 404.

**E22 `POST /admin/manual-deposits/:id/approve`**
Header `Idempotency-Key` bắt buộc; không có body. Cộng ví `amount` bằng một dòng ledger `purpose = MANUAL_DEPOSIT` tham chiếu yêu cầu, đổi trạng thái `APPROVED`, audit có `adminId`.
Response: `{ "request": { "id", "status": "APPROVED", "ledgerId" } }`. Lỗi: 404, 409 `CONFLICT` (đã xử lý với key khác), 409 `IDEMPOTENCY_CONFLICT`. Khuyến mãi áp hay không: chờ #6.

**E23 `POST /admin/manual-deposits/:id/reject`**
Body `{ "reason": string }` (bắt buộc, 5..500 ký tự). Đổi `REJECTED`, ví không đổi. Lỗi: 422, 404, 409 `CONFLICT`.

**E24 `GET /admin/payment-methods`**: `[{ code, enabled, minAmount, maxAmount, guideTitle, guideContent, guideStatus }]` cho `SEPAY` và `MANUAL`.

**E25 `PUT /admin/payment-methods/:method`** (`method` là `SEPAY` hoặc `MANUAL`)
Body: `enabled: boolean`, `minAmount?`, `maxAmount?` (`minAmount <= maxAmount`), `guideTitle?`, `guideContent?` (HTML làm sạch), `guideStatus?`. Tắt phương thức chỉ chặn tạo mới; webhook SePay cho giao dịch đã tạo vẫn xử lý.

### US7 - Chặn IP và brute force

**E26 `GET /admin/blocked-ips`**: query `source?` (`MANUAL`|`AUTO`), `active?: boolean`, `q?` (IP). Item: `{ id, ip, reason, attempts, source, blockedUntil|null, createdAt }`.

**E27 `POST /admin/blocked-ips`**: body `ip` (IPv4 hoặc IPv6 hợp lệ), `reason` (bắt buộc, 3..255), `blockedUntil?` (bỏ trống là vĩnh viễn, phải ở tương lai). Lỗi: 422 sai định dạng IP, 409 IP đã bị chặn.

**E28 `DELETE /admin/blocked-ips/:id`**: gỡ chặn, có hiệu lực ngay, audit. 404 nếu không có.

**E29 `POST /admin/blocked-ips/bulk-delete`**: body `{ "ids": ["uuid"] }` (1..500). Response `{ "removed": n, "notFound": ["uuid"] }`.

**E30 `POST /auth/login`** (Thay đổi, hợp đồng hiện có trong [001](../../001-identity-catalog/contracts))
Thêm: IP bị chặn nhận `403 IP_BLOCKED`; vượt ngưỡng `maxFailedLoginsPerIp` trong 15 phút thì IP bị khoá tự động; vượt `maxFailedLoginsPerAccount` thì tài khoản bị khoá tạm thời, đăng nhập đúng trong thời gian khoá vẫn bị từ chối. Mã lỗi khi bị khoá và việc có lộ tài khoản tồn tại hay không chờ quyết định C (FR-037 yêu cầu không lộ). Mọi lần khoá tự động ghi nhật ký và audit. OTP và quên mật khẩu chưa có trong BE (quyết định D).

### US8 - Khuyến mãi nạp

**E31 `GET /admin/deposit-promotions`**, **E32 `POST`**, **E33 `PATCH /:id`**, **E34 `DELETE /:id`**

| Trường | Kiểu | Validation |
| :-- | :-- | :-- |
| `minAmount` | decimal string | `> 0`, duy nhất giữa các mốc, trùng thì `409 CONFLICT` |
| `bonusPercent` | decimal | trong `(0, 100]`, tối đa 2 chữ số thập phân |
| `active` | boolean | mặc định `true` |

Item: `{ id, minAmount, bonusPercent, active, createdAt }`. Lỗi: 422, 409, 404.
Quy tắc: nhiều mốc cùng thoả thì áp mốc cao nhất (chờ #6), tiền thưởng làm tròn xuống đồng, ghi bằng dòng ledger `DEPOSIT_BONUS` riêng trong cùng transaction với dòng nạp, idempotent theo giao dịch nạp gốc.

### US9 - Kho và sản phẩm

**E35 `POST /admin/inventory-items/bulk-delete`**: body `{ "ids": ["uuid"] }` (1..500). Chỉ item `AVAILABLE` chuyển sang `VOID`.
Response `{ "processed": 4, "skipped": [{ "id": "uuid", "reason": "SOLD"|"RESERVED"|"NOT_FOUND"|"VOID" }] }`. Không bao giờ chạm `SOLD` (BIZ-10).

**E36 `POST /admin/inventory-items/bulk-move`**: body `{ "ids": [..], "targetVariantId": "uuid" }`. Chỉ item `AVAILABLE`. Response `{ "moved": n, "skipped": [{ "id", "reason" }] }`. Lỗi: 404 biến thể đích, 422.

**E37 `GET /admin/inventory-items/export`**

| Query | Kiểu | Ghi chú |
| :-- | :-- | :-- |
| `format` | `txt` \| `csv` | bắt buộc |
| `includePayload?` | boolean | mặc định `false`; `true` trả payload thật |
| `productVariantId?`, `status?` | | bộ lọc |

Response: tệp tải về (`Content-Disposition: attachment`), không bọc envelope; xuất theo luồng, tối đa số dòng cấu hình (vượt thì `422`). Khi `includePayload=true` ghi audit (ai, số lượng, bộ lọc, không ghi nội dung) **trước** khi trả dữ liệu; có thêm yêu cầu xác nhận hay giới hạn tần suất không chờ quyết định #10. CSV chống công thức độc.

**E38 `GET /admin/products/export`**: tệp CSV `name, category, price, costPrice, stock, status`; `costPrice` là giá vốn trung bình của các nick `AVAILABLE` đã có giá vốn; không có payload kho.

**E39 `POST /admin/products`**, **E40 `PATCH /admin/products/:id`** (Thay đổi, hợp đồng hiện có trong [001](../../001-identity-catalog/contracts))
Thêm `minPurchaseQty?: int >= 1` (mặc định 1), `maxPurchaseQty?: int | null` (`>= minPurchaseQty`), `sellOrder?: "OLDEST_FIRST" | "NEWEST_FIRST"` (mặc định `OLDEST_FIRST`). Lỗi: 422 khi `max < min`. Checkout ngoài khoảng trả `422 PURCHASE_QUANTITY_OUT_OF_RANGE`.

### US10 - Báo cáo và job

**E41 `GET /admin/reports/top-products`**: query `period` (`today`, `week`, `month`, `all`, mặc định `month`), `limit` (1..50, mặc định 10), `timezone?`. Item: `{ productId, name, quantitySold, revenue, profit, costMissing }` sắp xếp giảm dần theo `quantitySold`. Hợp đồng liên quan: [GET_admin_reports_summary.md](../../003-platform/contracts/system/GET_admin_reports_summary.md).

**E42 `GET /admin/jobs`**: danh sách `{ name, lastRunAt|null, lastStatus: "SUCCESS"|"FAILED"|null, lastError|null, intervalSeconds }`; `lastError` đã che secret. Job chưa chạy trả `lastRunAt = null`.

### US11 - Blog

**E43..E47 `/admin/blog-posts`** (list, create, get, update, delete)

| Trường | Kiểu | Validation |
| :-- | :-- | :-- |
| `title` | string | 1..255 |
| `slug` | string | duy nhất, chữ thường và dấu gạch ngang, trùng thì `409 CONFLICT` |
| `thumbnailUrl?` | string | `https` |
| `content` | string (HTML) | làm sạch trước khi lưu |
| `categoryId` | UUID | phải tồn tại |
| `status` | `DRAFT` \| `PUBLISHED` | |

Item thêm `viewCount`, `createdAt`, `updatedAt`. List lọc `status?`, `categoryId?`, `q?`.

**E48..E51 `/admin/blog-categories`** (list, create, update, delete): `name`, `slug` duy nhất; xoá chuyên mục còn bài trả `409 CONFLICT`.

**E52 `GET /blog/posts`** (Public): chỉ bài `PUBLISHED`, lọc `categoryId?`, `q?`. **E53 `GET /blog/posts/:slug`**: bài `DRAFT` hoặc không có trả 404. **E54 `GET /blog/categories`**. **E55 `POST /blog/posts/:slug/view`**: tăng `viewCount` bằng một câu `UPDATE`, trả `204`.

### US12 - Affiliate

Không dùng chung route, bảng, mã với `cashback/referrals` và seller (FR-051).

**E56 `POST /auth/register`** (Thay đổi, hợp đồng hiện có trong [001](../../001-identity-catalog/contracts)): thêm `affiliateCode?: string`; mã không tồn tại hoặc tự giới thiệu bị bỏ qua, không chặn đăng ký.

**E57 `POST /affiliate/clicks`** (Public): body `{ "code": string }`; ghi một lượt click; trả `204`.

**E58 `GET /affiliate/me`** (USER): `{ "code", "link", "enabled", "commissionPercent", "clicks", "signups", "totalCommission", "availableCommission", "minWithdrawAmount" }`; tạo link khi chưa có.

**E59 `GET /affiliate/commissions`** (USER): sổ hoa hồng của mình `{ id, amount, balanceBefore, balanceAfter, reason, refId, createdAt }`.

**E60 `POST /affiliate/withdrawals`** (USER): body `{ "amount": decimal string, "payoutInfo"?: string }`; header `Idempotency-Key`. Lỗi: 422 khi dưới `minWithdrawAmount` hoặc vượt hoa hồng khả dụng. Nơi nhận tiền (ngoài hay vào ví) chờ #5.

**E61 `GET /affiliate/withdrawals`** (USER): yêu cầu rút của mình.

**E62 `GET /admin/affiliate/links`**: link, số click, đăng ký, tổng hoa hồng theo người giới thiệu. **E63 `GET /admin/affiliate/commissions`**: lọc `accountId?`, `from?`, `to?`. **E64 `GET /admin/affiliate/withdrawals`**: lọc `status?`.

**E65 `POST /admin/affiliate/withdrawals/:id/approve`**: header `Idempotency-Key` bắt buộc; trừ hoa hồng khả dụng (không âm), ghi sổ hoa hồng, đổi `APPROVED`. Nếu chuyển vào ví thì thêm một dòng ledger `AFFILIATE_PAYOUT` (chờ #5). Lỗi: 404, 409 `CONFLICT`, 409 `IDEMPOTENCY_CONFLICT`, 422 `INSUFFICIENT_FUNDS`.

**E66 `POST /admin/affiliate/withdrawals/:id/reject`**: body `{ "reason": string }` bắt buộc.

Cấu hình `enabled`, `commissionPercent` (0..100), `minWithdrawAmount` qua `PUT /admin/settings/affiliate` (E08).

### US13 - Email campaign

**E67..E71 `/admin/email-campaigns`** (list, create, get, update, delete): `name` (1..150), `subject` (1..255), `body` (HTML làm sạch), `audience` (`ALL` | `HAS_DEPOSITED`). Chỉ sửa/xoá khi `DRAFT`, ngược lại `409`. Item thêm `status` (`DRAFT`, `RUNNING`, `COMPLETED`, `FAILED`), `total`, `sent`, `failed`, `startedAt?`, `finishedAt?`.

**E69 `GET /admin/email-campaigns/:id`**: thêm tiến trình `total`, `sent`, `failed`.

**E72 `POST /admin/email-campaigns/:id/start`**: tạo hàng đợi thư, đổi `RUNNING`, trả ngay `202` với `{ "campaign": { "id", "status": "RUNNING", "total" } }`; không gửi trong request. Lỗi: 409 `SMTP_NOT_CONFIGURED`, 409 `CONFLICT` (đã chạy), 404. Worker gửi bất đồng bộ, thử lại tối đa 3 lần, người đã tắt nhận email bị loại.

**E73 `PATCH /me/email-preferences`** (USER): body `{ "marketingOptOut": boolean }`. Spec chưa liệt kê endpoint này, chờ quyết định H.

### US14 - Tiền tệ, ngôn ngữ, giao diện

**E74..E77 `/admin/currencies`**: `code` (ISO 4217 hoa, duy nhất), `name`, `rateToVnd` (decimal string `> 0`), `isDefault` (chỉ một), `status` (`ACTIVE`|`INACTIVE`). Xoá mốc đang là mặc định trả `409`. Tiền tệ chỉ để hiển thị; ví, ledger, checkout, đơn luôn `VND`.

**E78..E81 `/admin/languages`**: `code` (duy nhất), `name`, `status`, `isDefault` (chỉ một).

Nhóm `branding` qua E08: `logoLightUrl`, `logoDarkUrl`, `faviconUrl`, `bannerUrls[]`, chỉ nhận URL `https`. E09 trả các giá trị đang bật.

---

## 4. Checklist cho từng file hợp đồng chi tiết

Khi triển khai endpoint, tạo file `contracts/<module>/<METHOD>_<path>.md` đủ 10 mục: `Endpoint`, `Mô tả`,
`Request`, `Validation`, `Response`, `Ràng buộc nghiệp vụ`, `Idempotency`, `Transaction & concurrency`,
`Dữ liệu nhạy cảm`, `Audit`. Mẫu: [GET_admin_dashboard_overview.md](../../003-platform/contracts/system/GET_admin_dashboard_overview.md).
