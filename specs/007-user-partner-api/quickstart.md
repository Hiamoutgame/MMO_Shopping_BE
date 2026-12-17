# Quickstart kiểm thử Partner API V1

1. **Admin cấp quyền đối tác (`/admin/integrations` hoặc API Admin)**
   - Admin gọi `PUT /api/v1/admin/partners/{accountId}/access` với `enabled: true`, `allowedScopes: ["products:read", "inventory:read", "orders:read", "orders:write"]`, `rateLimitPerMinute: 60`, `maxActiveKeys: 5`.
2. **USER tạo API Key & cấu hình IP (`/account/api`)**
   - User đăng nhập JWT vào `/account/api`, chọn tạo key với phạm vi nằm trong `allowedScopes`, tùy chọn `expiresAt` và danh sách `ipWhitelist`.
   - Sao chép chuỗi `mmo_live_...` ngay trên modal (hệ thống chỉ hiển thị 1 lần duy nhất).
3. **Gọi API Đối tác V1 với `X-API-Key`**
   - Xem tài liệu OpenAPI (public):
     ```bash
     curl -fsS "$MMO_BASE/partner/docs"
     ```
   - Lấy danh sách sản phẩm TikTok (`products:read`):
     ```bash
     curl -fsS "$MMO_BASE/partner/products?page=1&pageSize=20" \
       -H "X-API-Key: $MMO_PARTNER_KEY"
     ```
   - Lấy kho sẵn sàng bán (`inventory:read`, đúng giá bán trên shop, không lộ payload/giá vốn):
     ```bash
     curl -fsS "$MMO_BASE/partner/inventory?page=1&pageSize=20" \
       -H "X-API-Key: $MMO_PARTNER_KEY"
     ```
   - Đặt mua 1 tài khoản (`orders:write`, trừ ví, bắt buộc `Idempotency-Key`):
     ```bash
     curl -fsS -X POST "$MMO_BASE/partner/orders" \
       -H "X-API-Key: $MMO_PARTNER_KEY" \
       -H "Idempotency-Key: partner-demo-order-0001" \
       -H "Content-Type: application/json" \
       --data '{"inventoryItemId":"<INVENTORY_UUID>","partnerReference":"EXT-0001"}'
     ```
   - Lấy tài khoản bàn giao (`orders:read`):
     ```bash
     curl -fsS "$MMO_BASE/partner/orders/<ORDER_ID>/delivery" \
       -H "X-API-Key: $MMO_PARTNER_KEY"
     ```
4. **Xoay vòng & Thu hồi Key**
   - Gọi `POST /api/v1/me/api-keys/{id}/rotate` để thu hồi key cũ và nhận key mới giữ nguyên tên/scopes trong 1 transaction.
   - Tra cứu [contracts/README.md](contracts/README.md) và [data-model.md](data-model.md) để kiểm tra mã lỗi chuẩn (`401`, `403`, `409`, `429`).
