# Nghiên cứu API bán lại hàng số

MMO Shopping có danh mục, giá và kho tài khoản. Một user có thể mua từ kho chung qua API rồi bán lại trên website hoặc bot của mình. User cần biết đã mua và bán được bao nhiêu. Chủ shop cần biết key nào tạo đơn, bao nhiêu tiền đã trừ/hoàn qua ví và tiền nạp nào đã về ngân hàng.

Tài liệu này ghi lại các câu hỏi nghiên cứu và kết luận cho dự thảo. Yêu cầu, API, mô hình dữ liệu và thứ tự triển khai được hợp nhất trong [Spec Kit 007](../../../specs/007-user-partner-api/spec.md).

## Từ khóa tra cứu

| Câu hỏi | Từ khóa |
| --- | --- |
| Ai mua từ shop và ai thu tiền khách cuối? | `B2B reseller API`, `prepaid wallet`, `wholesale pricing`, `commission model` |
| Cấp và thu hồi credential thế nào? | `API key lifecycle`, `opaque token`, `key hashing and prefixing`, `scoped API key`, `key revocation` |
| Gắn đơn với người gọi và đối soát thế nào? | `order attribution`, `wallet ledger reconciliation`, `idempotent checkout` |

## Key thuộc về ai và lấy lại được không?

Một account USER có thể cấp nhiều key để nhận diện từng ứng dụng. Dashboard hiển thị secret một lần lúc cấp. Database giữ hash, prefix, tên, owner, quyền, trạng thái và các mốc thời gian. Khi mất secret, cấp key mới và thu hồi key cũ. Tài liệu API và địa chỉ endpoint có thể công bố. Secret do user giữ trong cấu hình backend của họ. [Stripe API keys](https://docs.stripe.com/keys)

Backend xác thực bằng `X-API-Key`, tra hash qua index và kiểm account, trạng thái và scope. Bản đầu kiểm trực tiếp PostgreSQL primary để request sau khi thu hồi có hiệu lực nhìn thấy trạng thái mới. Với write như checkout, kiểm lại trong transaction. Giới hạn 5 key hoạt động và 5 lần tạo mỗi giờ mỗi account là mặc định đề xuất để giữ quota ở mức dễ vận hành. Giữ metadata của key đã thu hồi để báo cáo đơn cũ. [Thiết kế backend và thu hồi](../../../specs/007-user-partner-api/plan.md)

## Tiền về shop và tiền lãi của user nằm ở đâu?

Nghiên cứu ban đầu có hai mô hình. Với ví trả trước, user nạp tiền để mua hàng của shop và tự thu tiền khách cuối. Với hoa hồng, khách cuối thanh toán cho shop, rồi shop ghi khoản phải trả cho người giới thiệu. Spec 007 chọn **ví trả trước** vì phù hợp luồng ví SePay hiện có và cách user tự bán, tự hưởng chênh lệch.

Ví dụ user nạp 200.000 VND, mua tài khoản giá 80.000 VND, rồi bán lại giá 100.000 VND:

- Shop thấy 200.000 VND nạp đã xác nhận theo account, và 80.000 VND ghi doanh thu từ ví theo key. Số dư 120.000 VND vẫn nằm ở ví user nếu chưa phát sinh giao dịch khác.
- User thấy đã nhập một tài khoản. Khi backend của user đồng bộ khoản thu và trạng thái đã giao, dashboard hiển thị đã bán một tài khoản và chênh lệch gộp 20.000 VND. Nếu chưa đồng bộ, dashboard báo chưa có dữ liệu bán lẻ.
- Đơn dùng `orders.account_id` hiện có và thêm `api_key_id` để gắn nguồn mua. Báo cáo dùng debit/refund đã ghi ledger. Lượt gọi danh sách và đọc báo cáo không phát sinh doanh thu.

[Quan hệ dữ liệu và ví dụ hoàn tiền](../../../specs/007-user-partner-api/data-model.md) · [Hợp đồng endpoint](../../../specs/007-user-partner-api/contracts/README.md)
