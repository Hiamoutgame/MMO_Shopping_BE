# Mô hình dữ liệu Partner API V1 (`007-user-partner-api`)

**Cập nhật:** 17/12/2026 (spec 008: giá theo `InventoryItem.price`, không còn biến thể). Trước đó 15/12/2026 (đồng bộ QĐ 4 — không có `partner_retail_sales`)

## Bảng & Quan hệ

| Bảng / Entity | Cột chính | Ràng buộc & Index |
| :--- | :--- | :--- |
| `partner_accesses` (`PartnerAccess`) | `id`, `account_id` (uuid UNIQUE), `enabled` (boolean default `false`), `allowed_scopes` (`text[]`), `rate_limit_per_minute` (`int` default 60), `max_active_keys` (`int` default 5), `ip_whitelist` (`text[]` default `'{}'`), `note` (`text` null), `granted_by` (`uuid` null), `granted_at` (`timestamptz`), `revoked_at` (`timestamptz` null), `created_at`, `updated_at` | FK `account_id -> accounts(id) ON DELETE CASCADE`, FK `granted_by -> accounts(id) ON DELETE SET NULL`; CHECK `rate_limit_per_minute > 0`, CHECK `max_active_keys > 0`; Index `enabled`. |
| `partner_api_keys` (`PartnerApiKey`) | `id`, `account_id` (uuid), `name` (`varchar(100)`), `key_prefix` (`varchar(24)`), `key_hash` (`char(64)` UNIQUE), `scopes` (`text[]`), `expires_at` (`timestamptz` null), `last_used_at` (`timestamptz` null), `revoked_at` (`timestamptz` null), `revoked_by` (`uuid` null), `rotated_from_key_id` (`uuid` null), `created_at`, `updated_at` | FK `account_id -> accounts(id) ON DELETE CASCADE`, FK `revoked_by -> accounts(id) ON DELETE SET NULL`, self-FK `rotated_from_key_id -> partner_api_keys(id) ON DELETE SET NULL`; UNIQUE `key_hash`; Index `(account_id, created_at DESC)`, Index `(account_id, revoked_at)`. |
| `partner_request_logs` (`PartnerRequestLog`) | `id`, `account_id` (uuid null), `api_key_id` (uuid null), `method` (`varchar(10)`), `path` (`varchar(255)`), `status_code` (`int`), `ip_address` (`varchar(64)` null), `duration_ms` (`int`), `error_code` (`varchar(64)` null), `request_id` (`varchar(64)` null), `created_at` (`timestamptz`) | FK `account_id -> accounts(id) ON DELETE SET NULL`, FK `api_key_id -> partner_api_keys(id) ON DELETE SET NULL`; Index `(account_id, created_at DESC)`, Index `(api_key_id, created_at DESC)`, Index `(created_at DESC)`. **Tuyệt đối không lưu header `X-API-Key`, body hoặc payload giao hàng.** |
| `orders` (`Order` — mở rộng) | `partner_api_key_id` (uuid null), `partner_reference` (`varchar(120)` null) | FK `partner_api_key_id -> partner_api_keys(id) ON DELETE SET NULL`; Partial UNIQUE `uq_orders_account_partner_ref` trên `(account_id, partner_reference) WHERE partner_reference IS NOT NULL`; Index `idx_orders_partner_api_key_paid_at` trên `(partner_api_key_id, paid_at)`. |
| `idempotency_records` (tái sử dụng) | `scope = 'partner-checkout:' + accountId`, `key`, `account_id`, `request_hash`, `status`, `response_body` | Đảm bảo mỗi retry cùng `Idempotency-Key` không tạo đơn/trừ ví trùng; `orders.idempotency_key` giữ `NULL` cho đơn đối tác để tránh đụng global unique. `response_body` chỉ chứa metadata đơn an toàn, **không chứa payload giải mã**. |

## Giá bán & Dòng tiền

- **Giá đối tác = đúng `InventoryItem.price` của tài khoản đang niêm yết trên shop** tại thời điểm giao dịch (`currency = 'VND'`, dạng decimal string `numeric(19,4)`).
- Khi đặt mua qua `POST /api/v1/partner/orders`:
  1. Kho phải là TikTok (`!slug.startsWith('buff-')`, `status = 'ACTIVE'`) và tài khoản `AVAILABLE` với `price > 0`. Mỗi đơn đối tác ứng với đúng một `InventoryItem`, `quantity = 1`.
  2. Trừ ví thông qua `FinanceService.debit` với `purpose = WalletTransactionPurpose.ORDER_PAYMENT`, ghi sổ `WalletTransaction` (`COMPLETED`) gắn `orderId`.
  3. Chốt `InventoryItem.status = 'SOLD'`, `orderItemId`, `soldAt = now()`.
  4. Ghi nhận `Order` (`status = COMPLETED`, `paymentStatus = PAID`, `paymentMethod = WALLET`, `paidAt = now()`, `deliveredAt = now()`, `partnerApiKeyId`, `partnerReference`).

## Báo cáo Admin (`/api/v1/admin/partners/report`)

- Chỉ tổng hợp số liệu từ shop (`orders` có `partner_api_key_id IS NOT NULL` và `wallet_transactions`):
  - `totalOrders`: số đơn đối tác đã thanh toán trong kỳ (`paidAt`).
  - `grossAmount`: tổng `orders.totalAmount` (`decimal string`).
  - `refundedAmount`: tổng `orders.refundedAmount` (`decimal string`).
  - `netAmount`: `grossAmount - refundedAmount` (`decimal string`).
- Không có bất kỳ cột hoặc tính toán nào cho doanh số bán lẻ ngoài hệ thống (`retail sync` đã gỡ bỏ).
