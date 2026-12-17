# Thập Cẩm MMO thiết kế API buff tương tác như thế nào

**Mỗi lần tạo đơn buff, API nhận một mã gói, một link cần buff và số lượt.** Muốn đặt hai gói thì gửi hai yêu cầu. Sau mỗi lần đặt, bên gọi lưu mã đơn riêng để xem tiến độ. Đây là hợp đồng API công khai dành cho đại lý và bot. [Tài liệu API Thập Cẩm MMO](https://thapcammmo.vn/tai-lieu-api/) · [Postman Collection chính thức](https://thapcammmo.vn/postman/thapcammmo-api.postman_collection.json)

## Nguồn và cách kiểm tra

Mình thử tải trang dịch vụ bằng HTTP để đọc HTML với `Selector` của Scrapling 0.5.2. Trang trả HTTP 403 trước khi có HTML của trang dịch vụ để phân tích. Bản công khai đọc được qua công cụ web cho thấy menu dẫn tới tài liệu API. Các chi tiết bên dưới được đối chiếu trực tiếp với tài liệu API, Postman và chính sách thanh toán do Thập Cẩm MMO công bố. [Trang dịch vụ](https://thapcammmo.vn/dich-vu/tang-tuong-tac-mang-xa-hoi/) · [Repo Scrapling](https://github.com/D4Vinci/Scrapling)

## Luồng từ chọn gói tới xem tiến độ

| Bước | API | Dữ liệu dùng trong bước |
| --- | --- | --- |
| Chọn gói | `GET /v1/services?serviceType=sell_buff` | Lấy `id` của gói. Danh sách có tên, giá theo tài khoản đang gọi và thông tin riêng của gói trong `meta`. |
| Đặt buff | `POST /v1/orders` | Gửi JSON chứa `serviceId`, `buffLink`, `quantity`. Backend xác định loại dịch vụ từ mã gói. Chỉ gói bình luận tùy chỉnh dùng thêm `buffComments`, mỗi dòng một câu. |
| Xem tiến độ | `GET /v1/orders/:orderCode` | Dùng `orderCode` nhận từ lần tạo đơn. Có thể xem danh sách qua `GET /v1/orders`, lọc theo loại dịch vụ, trạng thái và trang. |

`quantity` là số nguyên JSON và phải nằm trong khoảng `meta.min` đến `meta.max`. API dùng header `X-API-Key` và công bố giới hạn 100 yêu cầu/phút cho mỗi khóa. Các trạng thái đơn được công bố gồm `pending`, `processing`, `completed`, `cancelled`, `refunded` và `partially_refunded`. [Tài liệu API Thập Cẩm MMO](https://thapcammmo.vn/tai-lieu-api/)

Ví dụ minh họa, dùng mã gói giả và link mẫu.

```json
{
  "serviceId": "123",
  "buffLink": "https://example.com/video",
  "quantity": 100
}
```

Khi dùng API này, hệ thống kiểm tra thông tin đơn và số dư trước khi tạo đơn rồi trừ tiền ví. Khách xem lịch sử đơn và biến động số dư tại khu vực tài khoản. [Chính sách thanh toán](https://thapcammmo.vn/chinh-sach/thanh-toan/)

## Có chọn nhiều gói trong một lần được không?

Hợp đồng công khai nhận một `serviceId` và một `buffLink` cho đơn buff. Nếu muốn đặt 100 lượt xem và 50 lượt thích cho cùng một video, ứng dụng gửi một yêu cầu với mã gói lượt xem, rồi gửi yêu cầu khác với mã gói lượt thích. Mỗi yêu cầu có mã đơn riêng nên có thể theo dõi từng gói. Tài liệu công khai chưa mô tả API gộp nhiều gói buff hoặc nhiều link vào một đơn. [Tài liệu API Thập Cẩm MMO](https://thapcammmo.vn/tai-lieu-api/) · [Postman Collection chính thức](https://thapcammmo.vn/postman/thapcammmo-api.postman_collection.json)

## Đối chiếu với MMO Shopping

- **Giữ một gói cho mỗi yêu cầu.** MMO Shopping hiện tạo yêu cầu theo từng `campaignId`. Một khách có thể đặt gói lượt xem rồi đặt tiếp gói lượt thích. Hai yêu cầu có thể dùng cùng link nếu thuộc hai gói khác nhau. [Luồng Buff tương tác](../business/buff-tuong-tac.md#32-chi-tiết-từng-bước) · [Quy tắc kiểm tra trùng](../business/buff-tuong-tac.md#5-business-rules)
- **Đọc ô nhập và giới hạn từ gói đã chọn.** Tối thiểu màn hình cần link và số lượt. Nếu mở gói bình luận tự nhập, cả màn hình và backend cần hỗ trợ nội dung bình luận và chuyển đúng trường nhà cung cấp yêu cầu. [DTO đặt buff hiện tại](../../src/modules/buff-tuong-tac/dto/buff-request.dto.ts) · [Tài liệu Tăng Tương Tác Việt](T%C4%83ng%20t%C6%B0%C6%A1ng%20t%C3%A1c%20.md)
- **Tách quy tắc thanh toán khỏi thiết kế chọn gói.** Thập Cẩm MMO trừ ví lúc tạo đơn. Business rule hiện tại của MMO Shopping lưu yêu cầu chờ xử lý, chưa giữ hoặc trừ ví. Thời điểm thu tiền là một quyết định nghiệp vụ riêng. [Chính sách thanh toán Thập Cẩm MMO](https://thapcammmo.vn/chinh-sach/thanh-toan/) · [Business rule BR-BT-10](../business/buff-tuong-tac.md#5-business-rules)
- **Giữ đúng định dạng khi gọi nhà cung cấp.** API công khai của Thập Cẩm MMO dùng các đường dẫn REST và JSON. Tăng Tương Tác Việt dùng một URL `/api/v2`, trường `action` và dữ liệu dạng form. MMO Shopping có thể dùng mã gói và mã đơn riêng cho màn hình, rồi chuyển đổi khi gửi sang nhà cung cấp. [Postman Collection Thập Cẩm MMO](https://thapcammmo.vn/postman/thapcammmo-api.postman_collection.json) · [Tài liệu Tăng Tương Tác Việt](T%C4%83ng%20t%C6%B0%C6%A1ng%20t%C3%A1c%20.md)

Phạm vi xác minh là hợp đồng API công khai. Chưa xác minh giao diện đặt buff sau đăng nhập, số gói đang bán hoặc kết quả tạo đơn và trừ tiền thực tế.
