# Các phương pháp xử lí vấn đề lưu account

Tài liệu này ghi lại nội dung trao đổi để học tập và xây dựng demo với các tài khoản do giáo viên cấp. Đây là các phương án tham khảo, chưa phải tính năng đã được duyệt hay triển khai. Theo tài liệu phạm vi hiện tại của dự án, bán tài nguyên đã ra khỏi phạm vi sản phẩm.

## Bài toán

Một tài khoản có gói subscription đã kích hoạt sẽ tiếp tục hết thời gian trong khi nằm trong kho. Ví dụ, gói bắt đầu ngày 1/6 và hết hạn ngày 1/7. Nếu giao cho khách ngày 30/6 thì khách chỉ còn khoảng một ngày sử dụng. Mã hóa hoặc lưu trong database không thể dừng thời hạn của nhà cung cấp.

Muốn cam kết khách có đủ thời gian sử dụng, shop phải biết hạn thực tế hoặc có khả năng kích hoạt, gia hạn quyền sử dụng. Có ba cách để mô phỏng bài toán này.

## 1. Kích hoạt sau khi khách mua

```text
Tài khoản chưa kích hoạt → khách thanh toán → kích hoạt gói
                         → xác nhận thành công → giao tài khoản
```

Thời gian bắt đầu sau khi kích hoạt thành công nên tài khoản không bị trôi hạn trong kho. Admin có thể kích hoạt thủ công hoặc hệ thống gọi API chính thức nếu nhà cung cấp có hỗ trợ. Không phải dịch vụ nào cũng cung cấp khả năng này. [Stripe mô tả việc tạo subscription bắt đầu ngay hoặc ở thời điểm tương lai](https://support.stripe.com/questions/create-update-and-schedule-subscriptions), nhưng đó không phải bằng chứng rằng mọi dịch vụ đều hỗ trợ.

Nếu đã thanh toán nhưng kích hoạt thất bại, đơn cần có trạng thái chờ xử lý hoặc thất bại, cùng phương án thử lại hay hoàn tiền. Khi tích hợp dịch vụ ngoài, phải xử lý trường hợp yêu cầu thành công nhưng phản hồi bị mất để tránh kích hoạt hai lần. Với demo, có thể tạo một dịch vụ subscription giả lập và cho phép thử cả trường hợp thất bại.

## 2. Kiểm tra hạn còn lại trước khi giao

Admin ghi nhận ngày hết hạn của từng tài khoản. Khi khách mua, hệ thống chỉ chọn tài khoản còn đủ thời gian đã cam kết. Ví dụ, gói cam kết 30 ngày và thời điểm giao là 1/6 lúc 10:00 thì tài khoản cần còn hạn ít nhất tới 1/7 lúc 10:00.

Nếu không có tài khoản đủ hạn, hệ thống có thể báo hết hàng phù hợp. Tùy khả năng của nhà cung cấp và nội dung sản phẩm, shop cũng có thể gia hạn trước khi giao hoặc bán số ngày còn lại với mô tả rõ ràng. Cách này không ngăn thời gian trôi; hàng tồn có thể mất dần giá trị.

Ngày hạn trong database chỉ là giá trị được ghi nhận, không bảo đảm tài khoản bên ngoài vẫn hoạt động. Có thể kiểm tra qua API chính thức nếu có hoặc kiểm tra thủ công, đồng thời lưu thời điểm kiểm tra gần nhất. Nên ghi rõ cam kết là 30 × 24 giờ hay một tháng lịch, cùng múi giờ và thời điểm bắt đầu tính.

## 3. Cam kết duy trì quyền sử dụng

Shop có thể cam kết khách được dùng tới một ngày nhất định và chịu trách nhiệm gia hạn hoặc cung cấp phương án thay thế theo thỏa thuận. Ví dụ, khách được cam kết dùng tới 10/7 nhưng tài khoản hiện tại hết hạn 20/6; shop phải xử lý trước ngày 20/6.

Hai mốc cần tách biệt:

- `provider_expires_at`: hạn gói theo thông tin của nhà cung cấp.
- `customer_access_ends_at`: thời điểm kết thúc quyền sử dụng shop cam kết với khách.

Lưu mốc cam kết không tự gia hạn gói bên ngoài. Hệ thống cần theo dõi chênh lệch giữa hai mốc và đưa ra cảnh báo hoặc công việc xử lý.

## Luồng lưu và giao tài khoản hiện có

Trong code hiện tại, admin nhập `payload` của một tài khoản vào kho. [`InventoryService`](../../../../src/modules/inventory/services/inventory.service.ts) mã hóa payload và lưu vào `encrypted_payload`; các món mới có trạng thái `AVAILABLE`. Trường `metadata` không được mã hóa bằng cơ chế này, vì vậy không đặt mật khẩu trong đó.

Khi checkout, [`CommerceService`](../../../../src/modules/commerce/services/commerce.service.ts) kiểm tra giỏ hàng và sản phẩm `AUTO`, tạo đơn, chọn và khóa món còn hàng, chuyển món qua `RESERVED` rồi `SOLD`, trừ tiền ví và hoàn tất trong transaction. Backend giải mã payload để trả trong `deliveryPayload`. Chi tiết đơn chỉ trả nội dung giao hàng khi người xem là chủ đơn và đơn đáp ứng điều kiện thanh toán, trạng thái.

Code chọn hàng theo biến thể và trạng thái `AVAILABLE`; chưa có điều kiện kiểm tra thời hạn subscription trong bước chọn. `warrantyExpiresAt` là thời hạn bảo hành của dòng đơn, không xác nhận hạn thực tế của gói bên ngoài.

## Mã hóa và giới hạn

[`CryptoService`](../../../../src/common/crypto/crypto.service.ts) dùng AES-256-GCM. Khóa được dẫn xuất từ cấu hình `INVENTORY_ENCRYPTION_KEY`; mỗi lần mã hóa tạo IV ngẫu nhiên. Bản lưu gồm phiên bản, IV, authentication tag và dữ liệu mã hóa. Tag giúp phát hiện việc sửa bản mã hoặc giải mã bằng khóa sai.

Khác với hash mật khẩu đăng nhập một chiều, payload tài khoản phải có thể giải mã để giao cho khách. Người có khóa và bản mã có thể đọc dữ liệu. Không lưu khóa trong source code; cần kiểm soát quyền truy cập và có phương án sao lưu, khôi phục.

Có hai điểm cần kiểm tra nếu phát triển tiếp:

1. Response checkout chứa `deliveryPayload` đã giải mã và được lưu bởi [`IdempotencyService`](../../../../src/modules/system/services/idempotency.service.ts) trong `response_body` dạng JSON. Do đó, mã hóa ở cột kho không đồng nghĩa mọi bản sao trong database đều được mã hóa.
2. Code ghi `encryptionKeyVersion = 1` nhưng giải mã bằng khóa hiện tại trong cấu hình. Nếu đổi khóa mà không giữ khóa cũ hoặc mã hóa lại dữ liệu theo quy trình phù hợp, dữ liệu cũ sẽ không giải mã được.

Sau khi thông tin được giao, người nhận có thể sao chép hoặc thay đổi nó. Mã hóa dữ liệu lưu trữ không thu hồi được thông tin đã giao.

## Hướng demo đề xuất

Dùng tài khoản giả lập hoặc tài khoản được giáo viên cấp và mô phỏng cách kiểm tra hạn còn lại:

1. Ghi ngày hết hạn giả lập và thời điểm kiểm tra gần nhất cho từng tài khoản.
2. Công bố thời lượng cam kết và quy tắc tính thời gian.
3. Trong transaction checkout, chọn và khóa món còn hàng có đủ thời hạn tính từ thời điểm giao.
4. Nếu không có món phù hợp, báo hết hàng và không hoàn tất giao dịch.
5. Hiển thị hạn đã ghi nhận và hạn cam kết trong đơn.

Để tìm hiểu kích hoạt sau mua, có thể thay bước kiểm tra hạn bằng dịch vụ subscription giả lập, lưu thời điểm kích hoạt và hết hạn, rồi thử các tình huống lỗi và thử lại. Đây là đề xuất học tập, chưa phải thay đổi đã triển khai.

Ví dụ về ChatGPT trong cuộc trao đổi chỉ nhằm giải thích bài toán thời hạn. [Chính sách chia sẻ tài khoản OpenAI](https://help.openai.com/en/articles/10471989-openai-account-sharing-policy) quy định tài khoản dành cho cá nhân tạo tài khoản; dùng dữ liệu giả lập cho bài demo.
