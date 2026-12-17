# Hợp đồng API Partner V1 (`007-user-partner-api`)

**Cập nhật:** 15/12/2026 (Chặng 4 — QĐ 4, đã gỡ bỏ retail sync).  
Toàn bộ API tuân thủ [quy ước envelope & kiểu dữ liệu](../../../docs/api/conventions.md), [đặc tả](../spec.md) và [mô hình dữ liệu](../data-model.md). Tiền tệ dùng decimal string (`numeric(19,4)`, VND) theo đúng giá niêm yết trên shop.

## Danh mục Endpoint

### 1. Admin Quản trị Đối tác (JWT `ADMIN`)

| Endpoint | Contract |
| :--- | :--- |
| `GET /api/v1/admin/partners` | [`GET_admin_partners.md`](GET_admin_partners.md) |
| `PUT /api/v1/admin/partners/{accountId}/access` | [`PUT_admin_partners_accountId_access.md`](PUT_admin_partners_accountId_access.md) |
| `GET /api/v1/admin/partners/keys` | [`GET_admin_partners_keys.md`](GET_admin_partners_keys.md) |
| `POST /api/v1/admin/partners/keys/{id}/revoke` | [`POST_admin_partners_keys_id_revoke.md`](POST_admin_partners_keys_id_revoke.md) |
| `GET /api/v1/admin/partners/logs` | [`GET_admin_partners_logs.md`](GET_admin_partners_logs.md) |
| `GET /api/v1/admin/partners/report` | [`GET_admin_partners_report.md`](GET_admin_partners_report.md) |

### 2. User Partner Portal (JWT `USER`)

| Endpoint | Contract |
| :--- | :--- |
| `GET /api/v1/me/partner/access` | [`GET_me_partner_access.md`](GET_me_partner_access.md) |
| `PATCH /api/v1/me/partner/ip-whitelist` | [`PATCH_me_partner_ip_whitelist.md`](PATCH_me_partner_ip_whitelist.md) |
| `GET /api/v1/me/api-keys` | [`GET_me_api_keys.md`](GET_me_api_keys.md) |
| `POST /api/v1/me/api-keys` | [`POST_me_api_keys.md`](POST_me_api_keys.md) |
| `POST /api/v1/me/api-keys/{id}/rotate` | [`POST_me_api_keys_id_rotate.md`](POST_me_api_keys_id_rotate.md) |
| `DELETE /api/v1/me/api-keys/{id}` | [`DELETE_me_api_keys_id.md`](DELETE_me_api_keys_id.md) |
| `GET /api/v1/me/partner/orders` | [`GET_me_partner_orders.md`](GET_me_partner_orders.md) |
| `GET /api/v1/me/partner/logs` | [`GET_me_partner_logs.md`](GET_me_partner_logs.md) |

### 3. Partner API V1 (`X-API-Key` + Docs public)

| Endpoint | Xác thực & Scope | Contract |
| :--- | :--- | :--- |
| `GET /api/v1/partner/products` | `X-API-Key` · `products:read` | [`GET_partner_products.md`](GET_partner_products.md) |
| `GET /api/v1/partner/inventory` | `X-API-Key` · `inventory:read` | [`GET_partner_inventory.md`](GET_partner_inventory.md) |
| `POST /api/v1/partner/orders` | `X-API-Key` · `orders:write` | [`POST_partner_orders.md`](POST_partner_orders.md) |
| `GET /api/v1/partner/orders` | `X-API-Key` · `orders:read` | [`GET_partner_orders.md`](GET_partner_orders.md) |
| `GET /api/v1/partner/orders/{id}` | `X-API-Key` · `orders:read` | [`GET_partner_orders_id.md`](GET_partner_orders_id.md) |
| `GET /api/v1/partner/orders/{id}/delivery` | `X-API-Key` · `orders:read` | [`GET_partner_orders_id_delivery.md`](GET_partner_orders_id_delivery.md) |
| `GET /api/v1/partner/docs` | Public (OpenAPI 3.0.3 JSON) | [`GET_partner_docs.md`](GET_partner_docs.md) |

### 4. Bản nháp cũ đã ngừng sử dụng (Retired)

- [`PUT_partner_orders_id_retail_sale.md`](PUT_partner_orders_id_retail_sale.md) — **RETIRED** (không làm retail sync theo QĐ 4).
- [`GET_partner_inventory_items.md`](GET_partner_inventory_items.md) — **RETIRED** (thay bằng `GET /api/v1/partner/inventory`).
- [`GET_me_partner_report.md`](GET_me_partner_report.md) — **RETIRED** (thay bằng `GET /api/v1/me/partner/orders` & `logs`).
- [`GET_partner_report.md`](GET_partner_report.md) — **RETIRED** (gỡ bỏ theo QĐ 4).

## Quy tắc xác thực & mã lỗi chuẩn

- 4 scope hợp lệ: `products:read`, `inventory:read`, `orders:read`, `orders:write`.
- Thiếu header `X-API-Key`, key không hợp lệ, đã thu hồi (`revokedAt != null`) hoặc hết hạn (`expiresAt <= now`) → `401 UNAUTHORIZED`.
- Tài khoản không ở trạng thái `ACTIVE`, chưa được Admin bật `partner_accesses.enabled`, IP không nằm trong `ipWhitelist` (nếu có cấu hình), hoặc thiếu scope → `403 FORBIDDEN` (hoặc `IP_NOT_ALLOWED` / `INSUFFICIENT_SCOPE` tùy điều kiện).
- Vượt ngưỡng `rateLimitPerMinute` → `429 RATE_LIMITED` kèm header `Retry-After`.
- Tất cả response bọc bằng `createApiResponse`, secret `apiKey` chỉ trả 1 lần với `Cache-Control: no-store`.
