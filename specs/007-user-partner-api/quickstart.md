# Chạy thử API bán lại trên staging

Dùng hợp đồng dự thảo này sau khi API được triển khai. Cần user thử nghiệm, một variant TikTok AUTO đã mở cho đối tác và một inventory item giá 80.000 VND. Nạp ví 200.000 VND qua luồng SePay test và đợi trạng thái xác nhận.

1. Đăng nhập với role USER, mở **Tích hợp API**, tạo key cùng các scope dùng trong luồng dưới đây. Sao chép key vào cấu hình bí mật của backend. Ví dụ dùng `MMO_BASE` cho origin HTTPS của staging kèm `/api/v1`, và `MMO_PARTNER_KEY` cho secret.
2. Lấy danh sách tài khoản đang bán.

   ```bash
   curl -fsS "$MMO_BASE/partner/inventory-items?page=1&pageSize=20" \
     -H "X-API-Key: $MMO_PARTNER_KEY"
   ```

3. Lưu một mã tham chiếu riêng cho đơn và idempotency key trước khi gọi mua. Thay `INVENTORY_UUID` bằng ID của món đã chọn.

   ```bash
   curl -fsS -X POST "$MMO_BASE/partner/orders" \
     -H "X-API-Key: $MMO_PARTNER_KEY" \
     -H "Idempotency-Key: staging-web-a-order-1042" \
     -H "Content-Type: application/json" \
     --data '{"inventoryItemId":"INVENTORY_UUID","externalOrderRef":"web-a-order-1042","maxUnitPrice":"80000.0000"}'
   ```

   Lưu `data.orderId` bên cạnh đơn bán lẻ. Khi timeout hoặc mất response, gửi lại body và `Idempotency-Key` đã lưu. Khi nhận `409 EXTERNAL_ORDER_REF_CONFLICT`, tìm đơn theo `externalOrderRef` trong report với khoảng ngày bao gồm lần checkout đầu.

4. Dùng scope `orders:delivery` gọi `GET /api/v1/partner/orders/{id}/delivery` tại backend. Giữ response trong luồng bàn giao đã xác thực cho khách. Tắt log body cho lời gọi này.
5. Khi hệ thống đối tác xác nhận đã thu 100.000 VND và giao hàng, gửi snapshot. `MMO_ORDER_ID` là ID lấy từ bước mua.

   ```bash
   curl -fsS -X PUT "$MMO_BASE/partner/orders/$MMO_ORDER_ID/retail-sale" \
     -H "X-API-Key: $MMO_PARTNER_KEY" \
     -H "Content-Type: application/json" \
     --data '{"revision":1,"retailStatus":"SOLD","retailReceived":"100000.0000","retailRefunded":"0.0000"}'
   ```

   Giữ revision khi retry cùng snapshot. Tăng revision khi thay đổi dữ liệu, ví dụ sau khi hoàn tiền một phần cho khách.

6. Đọc số liệu trên dashboard user hoặc `GET /api/v1/partner/report`. Đặt khoảng ngày chứa `paidAt`. USER thấy 1 đã nhập, 1 đã bán, giá nhập 80.000 VND và chênh lệch gộp 20.000 VND. ADMIN thấy 1 giao qua key, 80.000 VND net từ ví và 200.000 VND tiền nạp đã xác nhận khi chọn account và kỳ có mốc nạp.
7. Tạo key mới, cập nhật cấu hình đối tác, rồi thu hồi key cũ. Gọi API với key cũ trả `401`. Báo cáo vẫn gắn order với key đã tạo đơn.

Tra cứu [scope, lỗi và hợp đồng](contracts/README.md) và [cách tính báo cáo](data-model.md).
