# Tích hợp API Tăng Tương Tác Việt

Nguồn chuẩn là [tài liệu API đã lưu trong repo](../../docs/research/T%C4%83ng%20t%C6%B0%C6%A1ng%20t%C3%A1c%20.md). Mục này ghi hợp đồng tích hợp của MMO Shopping.

## Kết nối và cấu hình gói

Gọi `POST` đến `TANG_TUONG_TAC_API_URL`, mặc định là `https://tangtuongtacviet.com/api/v2`. Gửi form `application/x-www-form-urlencoded` với `key` lấy từ `TANG_TUONG_TAC_API_KEY` và trường `action`. Nhà cung cấp trả JSON.

Khi admin lưu mã dịch vụ, backend gọi `action=services`, tìm theo trường `service`, đọc `type`, `min` và `max`. Gói lưu nền tảng, mã dịch vụ, loại và giới hạn đã xác minh. Phạm vi đặt tự động gồm `Default` và `Custom Comments`. Gói cũ xuất hiện trong danh sách đặt hàng sau khi admin xác minh lại mapping và lưu cấu hình.

## Gửi đơn và ghi mã đơn

Worker lưu trạng thái `CHECKING` bằng cập nhật có điều kiện trước khi gửi. Dữ liệu dùng mã dịch vụ đã lưu lúc khách đặt.

| Loại | Form gửi thêm ngoài `key`, `action=add`, `service`, `link` |
| --- | --- |
| `Default` | `quantity` |
| `Custom Comments` | `comments`, ghép mỗi câu bằng một ký tự LF. |

Worker chỉ chuyển sang `PROCESSING` sau khi nhận mã đơn hợp lệ. Lỗi từ chối rõ ràng chuyển `FAILED`. Nếu mất mạng, timeout hoặc không có mã hợp lệ trong phản hồi, worker giữ `CHECKING` và ghi lý do đối soát. Nhà cung cấp chưa công bố cơ chế chống tạo trùng cho `add`, nên client chỉ gửi một lần. Admin xác minh trên hệ thống nhà cung cấp rồi gắn `externalOrderId` khi chuyển sang `PROCESSING`. Đọc tiếp [hợp đồng API quản trị](../004-single-owner-shop/contracts/api/API_UPDATES_SUMMARY.md#1-buff-tương-tác).

Nếu ghi hàng đợi gặp lỗi, tiến trình nền tìm lại yêu cầu `PENDING` có cấu hình gửi đã lưu. Mã yêu cầu làm mã job. Yêu cầu cũ không có cấu hình gửi đã lưu được đối soát riêng trước khi triển khai.

## Theo dõi

Mỗi 30 giây backend gửi `action=status` kèm `order` cho các đơn đang theo dõi. Dữ liệu không hợp lệ không thay đổi tiến độ.

| Trạng thái nhà cung cấp | Trạng thái nội bộ | Số lượt |
| --- | --- | --- |
| `Pending`, `Processing`, `In progress` | `PROCESSING` | Cập nhật số đã làm, số thất bại bằng 0. |
| `Completed` | `COMPLETED` | Đủ số lượt đã đặt, kể cả khi phản hồi có `remains: "-2"`. |
| `Partial` | `PARTIAL_SUCCESS` | Số còn thiếu được giới hạn từ 0 đến số lượt đặt. |
| `Canceled` | `CANCELLED` | Ghi số đã làm và số còn thiếu. |

Ứng dụng còn có lời gọi đọc `balance`. Batch status và refill được mô tả trong tài liệu gốc. Luồng đặt hiện tại theo dõi từng đơn. `Package`, `Special` và `Special 1` chưa mở đặt.
