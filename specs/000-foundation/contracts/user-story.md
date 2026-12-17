> Nguồn: `docs/database/userStory.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Tài Liệu User Story

**Mô tả**: MMO Shopping là shop bán hàng số. User mua sản phẩm số bằng ví nội bộ, có thể dùng voucher giảm giá, đặt Buff tương tác, trao đổi hỗ trợ với admin và yêu cầu bảo hành.

**Roles chính**: `User`, `Admin`

> **Chung Sức hiện tại:** đọc [User Story và Business Rule Chung Sức] (../business/chung-suc.md — link gãy sẵn ở bản gốc, chưa có đường dẫn thay thế). Module campaign đang nhận mã thành PENDING và cho hủy; chưa có gọi tools hoặc thu tiền. US-USR-16/17 và US-ADM-06 (mã tiếp sức/automation) đã gỡ khỏi code ngày 2026-12-13.

> **Làm rõ nghiệp vụ — 23/10/2026:** Đây là shop do một chủ shop tự cung cấp hàng/dịch vụ. `ADMIN` chính là chủ shop, đồng thời thực hiện việc bán hàng và quản lý kho chung; khách dùng `USER`. Không có role seller độc lập trong thiết kế đích. Xem [nghiệp vụ](../../004-single-owner-shop/contracts/business/single-owner-shop.md), [API](../../004-single-owner-shop/contracts/api-single-owner-shop.md), [plan](../../004-single-owner-shop/history/plan-single-owner-shop.md), [rule](rule-business.md). Code đã tạm ngừng seller theo [bản thay đổi](../../004-single-owner-shop/history/changes/seller-role-disabled-2026-10-23.md); tài khoản seller cũ dùng quyền USER, vẫn giữ role/dữ liệu cũ trong DB để chuyển riêng sau.

---

## 1. Role: User

| Mã          | User Story                        | Chi tiết / tiêu chí chấp nhận                                                                                                                   |
| :---------- | :-------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `US-USR-01` | Đăng ký tài khoản                 | Email là duy nhất, mật khẩu được hash, account mặc định role `USER`, tạo cart và ví VND mặc định.                                               |
| `US-USR-02` | Đăng nhập vào hệ thống            | Nhận JWT access token và refresh session; cập nhật `lastLoginAt`.                                                                               |
| `US-USR-03` | Làm mới phiên đăng nhập           | Refresh token được hash trong DB, rotate token, phát hiện reuse.                                                                                |
| `US-USR-04` | Đăng xuất                         | Thu hồi phiên hiện tại; hỗ trợ đăng xuất tất cả thiết bị.                                                                                       |
| `US-USR-05` | Xem danh sách sản phẩm đang bán   | Chỉ hiển thị Kho (product) active và còn tài khoản đang bán.                                                                                        |
| `US-USR-06` | Xem chi tiết sản phẩm             | Hiển thị mô tả, ảnh, giá thấp nhất, số tài khoản khả dụng, thời hạn bảo hành của Kho nếu có.                                                                |
| `US-USR-07` | Lọc danh sách sản phẩm            | V1 lọc theo category, khoảng giá, trạng thái bán, tồn kho. Rating chuyển sang V2 vì chưa có review/rating domain.                               |
| `US-USR-08` | Quản lý danh sách yêu thích       | Thêm/xóa/xem favorite; một user không favorite trùng một product.                                                                               |
| `US-USR-09` | Ghi nhận lịch sử xem              | Lưu view theo account hoặc session ẩn danh để thống kê/admin reporting.                                                                         |
| `US-USR-10` | Thêm sản phẩm vào giỏ hàng        | Cart item trỏ tới `InventoryItem` (một tài khoản), không có quantity, không trùng tài khoản trong cùng cart (spec 008).                                                          |
| `US-USR-11` | Nạp tiền vào ví                   | Callback cổng thanh toán idempotent, không cộng tiền hai lần.                                                                                   |
| `US-USR-12` | Thanh toán sản phẩm trong giỏ     | Trừ ví, tạo order/order item, giữ/giao inventory trong cùng workflow transaction an toàn.                                                       |
| `US-USR-13` | Áp dụng voucher khi checkout      | Voucher phải active, còn hạn, còn lượt dùng và thỏa điều kiện đơn hàng.                                                                         |
| `US-USR-14` | Xem lịch sử giao dịch và đơn hàng | User chỉ xem dữ liệu của chính mình.                                                                                                            |
| `US-USR-15` | Xem chi tiết đơn hàng             | Xem trạng thái order, payment, item đã mua, payload giao hàng theo quyền.                                                                       |
