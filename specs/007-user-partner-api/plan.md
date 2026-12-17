# Kế hoạch triển khai Partner API V1 (`007-user-partner-api`)

**Cập nhật:** 15/12/2026  
**Đặc tả:** [spec.md](spec.md)  
**Trạng thái:** Đã chốt thực thi Chặng 4

## Tóm tắt kiến trúc

Xây dựng module độc lập `PartnerModule` (`src/modules/partner/`) tích hợp một chiều với `IdentityModule`, `CatalogModule`, `InventoryModule`, `CommerceModule`, `FinanceModule` và `SystemModule`:
- Không sử dụng `retail sync` (`partner_retail_sales` đã loại bỏ).
- `IntegrationModule` (`src/modules/integration/`) giữ nguyên tương thích phía BE nhưng UI `/admin/integrations` chuyển sang quản lý Partner API V1 (`BIZ-UI-08`).

## Đối chiếu Hiến pháp

| Nguyên tắc | Thiết kế & Kiểm chứng |
| :--- | :--- |
| **I. Role & Auth** | JWT `ADMIN` cho `/api/v1/admin/partners*`; JWT `USER` cho `/api/v1/me/partner*` và `/api/v1/me/api-keys*` (bắt buộc `partner_accesses.enabled = true`); `X-API-Key` + `PartnerApiKeyGuard` + `@RequirePartnerScope` chỉ áp trên `/api/v1/partner/*`. |
| **II. Tiền & Hàng ACID** | `POST /api/v1/partner/orders` dùng 1 transaction: `IdempotencyService.begin` (`scope: 'partner-checkout:' + accountId`) → lock `Account` → `PartnerAccess` → `PartnerApiKey` → lock `InventoryItem` (`pessimistic_write`) → tạo `Order`/`OrderItem` → `FinanceService.debit`. Tiền dùng decimal string `numeric(19,4)`. |
| **III. Bảo mật dữ liệu** | Chỉ lưu SHA-256 `keyHash` + `keyPrefix`; `apiKey` trả 1 lần với `Cache-Control: no-store`; `redactSecrets` bổ sung `x-api-key`, `keyHash`, `plainKey`, `rawKey`; `partner_request_logs` không lưu header/body/payload; partner listing/inventory không lộ `costPrice` hoặc `encryptedPayload`. |
| **IV. Migration** | Tạo migration mới `src/database/migrations/1796800200000-CreatePartnerApiV1.ts` (không sửa migration cũ), kiểm thử `up/down/up` trên `NODE_ENV=test`. |
| **V. Modular Monolith** | `PartnerModule` nhập trực tiếp entity cụ thể, không tạo barrel `index.ts` re-export entity, không tạo circular import. |
| **VI. Hợp đồng & Envelope** | Toàn bộ endpoint dùng `createApiResponse` và có file contract 10 mục trong `contracts/`. |
| **VII. Bằng chứng thực thi** | Pass `npm run build`, `npm run lint`, `npm test`, migration `up/down/up` trên DB test, FE `pnpm lint` & `pnpm build`, `check-specs-links.mjs` 0 link gãy mới. |

## Thiết kế chi tiết Backend (`src/modules/partner/`)

1. **Entities & Migration (`1796800200000-CreatePartnerApiV1.ts`)**:
   - `PartnerAccess` (`partner_accesses`), `PartnerApiKey` (`partner_api_keys`), `PartnerRequestLog` (`partner_request_logs`).
   - Mở rộng `Order` (`orders`): `partner_api_key_id` (`uuid NULL FK -> partner_api_keys(id) ON DELETE SET NULL`), `partner_reference` (`varchar(120) NULL`), partial unique `(account_id, partner_reference)`.
2. **Inventory Locking Helper (`InventoryService.reserveAndSellSpecificItem`)**:
   - Khóa bi quan `InventoryItem` theo `id`, kiểm tra `status === AVAILABLE`, gán `orderItemId` + `SOLD` + `soldAt` trong transaction.
3. **Admin Service & Controller (`/api/v1/admin/partners*`)**:
   - Bật/tắt quyền, gán `allowedScopes` (`products:read`, `inventory:read`, `orders:read`, `orders:write`), `rateLimitPerMinute`, `maxActiveKeys`, `ipWhitelist`, `note`.
   - Danh sách key toàn hệ thống + admin revoke (`AdminAuditLog`), danh sách `partner_request_logs`, báo cáo tổng hợp đối tác dựa trên `orders` + `wallet_transactions` (không có retail sync).
4. **User Portal Service & Controller (`/api/v1/me/partner*`, `/api/v1/me/api-keys*`)**:
   - Xem trạng thái quyền đối tác, cập nhật `ipWhitelist`, CRUD/rotate API Key (`POST /api-keys`, `POST /api-keys/:id/rotate`, `DELETE /api-keys/:id`), xem đơn đối tác & request log cá nhân.
   - Không dùng `AuditService` (chỉ dành cho admin) cho thao tác của USER.
5. **Partner Guard, Rate Limit, Request Log, Commerce & OpenAPI (`/api/v1/partner/*`)**:
   - `PartnerApiKeyGuard` + `@RequirePartnerScope` + `ip-match.util.ts` + `PartnerRateLimitService` (Redis + fallback Map) + `PartnerRequestLogInterceptor`.
   - Endpoints: `GET /products`, `GET /inventory`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `GET /orders/:id/delivery`, `GET /docs`.

## Thiết kế chi tiết Frontend (`MMO_Shopping_FE`)

1. **`/admin/integrations` (`AdminIntegrationsPage.tsx`)**: chuyển hoàn toàn sang Partner API Integration (`BIZ-UI-08`) với 4 tab: **Đối tác & Quyền**, **API Keys**, **Nhật ký Request**, **Báo cáo doanh thu**.
2. **User Partner Portal (`/account/api` — `PartnerApiPage.tsx`)**:
   - Gắn link từ `AccountPage.tsx` (không sửa `Header.tsx`).
   - User chưa bật quyền thấy banner hướng dẫn + liên kết `/tickets`.
   - User đã bật quyền dùng 4 tab: **API Keys** (tạo/rotate + modal hiển thị secret 1 lần có nút copy/thu hồi), **Cài đặt IP** (IP whitelist), **Đơn hàng & Nhật ký**, **Tài liệu OpenAPI** (tải JSON & copy cURL).

## Tài liệu liên quan

- [spec.md](spec.md)
- [data-model.md](data-model.md)
- [quickstart.md](quickstart.md)
- [tasks.md](tasks.md)
- [contracts/README.md](contracts/README.md)
