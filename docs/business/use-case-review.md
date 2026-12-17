# Rà soát use case hệ thống MMO Shopping

Ngày: 14/12/2026. Đối chiếu 44 use case với code backend (nhánh `feature/direct-payment`), frontend (nhánh `dev`) và spec 000–007. Kết luận dựa trên đọc code, chưa chạy thử trên hệ thống thật.

Ký hiệu: **Khớp** = code chạy theo luồng chính đã mô tả. **Lệch** = có code nhưng thiếu hoặc khác mô tả. **Chưa có** = chưa có chức năng.

## 1. Lỗi phải sửa trước

| Mã | Use case | Vấn đề | Hậu quả | Bằng chứng |
|---|---|---|---|---|
| L1 | UC-U15, S03 | Đặt buff không trừ ví, không tạo đơn. Hệ thống vẫn tự gửi yêu cầu sang nhà cung cấp | Khi đã cấu hình `TANG_TUONG_TAC_API_KEY`, ai có tài khoản cũng đặt buff miễn phí bằng tiền của shop | `buff-tuong-tac.service.ts` `joinCampaign`, `buff-worker.processor.ts`; BR-BT-10 |
| L2 | Chưa có UC | Nút thanh toán QR ở giỏ hàng gọi `/checkout/qr`, API này không tồn tại. Frontend tự tạo đơn giả kèm số tài khoản ngân hàng giả | Khách có thể chuyển tiền vào số tài khoản không phải của shop | `qrCheckoutApi.ts` `createQrOrder`, `CartPage.tsx` |
| L3 | UC-A06 | Admin đổi đơn sang trạng thái bất kỳ, không kiểm tra chuyển trạng thái | Đặt `REFUNDED` mà không ghi hoàn tiền; hủy đơn mà không nhả kho | `commerce.service.ts` `updateOrderStatus` |
| L4 | UC-U14 | API bắt buộc `inventoryItemId`, nhưng chi tiết đơn không trả mã này và form của khách không gửi | Khách không tạo được yêu cầu bảo hành | `CreateWarrantyClaimDto`, `serializeOrder`, FE `models/warranty.ts` |
| L5 | UC-U14, U16 | Không kiểm tra đơn đã thanh toán khi tạo bảo hành hoặc đánh giá | Đơn QR đang chờ tiền vẫn đánh giá được, vì nick giữ chỗ đã gắn vào đơn | `createWarrantyClaim`, `createReview` |
| L6 | UC-A04, U16 | Admin không nhập được ảnh; không có API cho khách xem từng nick | Khách không chọn được nick cụ thể, trái REQ-02, REQ-03. Checkout tự lấy nick `AVAILABLE` cũ nhất | `CreateInventoryItemDto`, `reserveForOrderItem` |
| L7 | Chưa có UC | Mua không cần đăng nhập bị chặn ở 3 chỗ: cần token, OTP không được gửi qua email, email bị gán vào cột mã tài khoản kiểu UUID | Khách vãng lai không mua được | `CommerceController`, `EmailVerificationService.sendOTP`, `checkoutDirect` |
| L8 | UC-U08 | Đơn QR hết hạn nhả kho nhưng không trả lại lượt voucher | Khách mất lượt voucher dù chưa mua | `payment-timeout.worker.ts` |
| L9 | UC-A07 | Kiểm tra trùng khi hoàn tiền không tính mã đơn | Dùng lại key với cùng nội dung cho đơn khác sẽ nhận kết quả của đơn cũ, đơn mới không được ghi hoàn tiền | `refundOrder` |

## 2. Trạng thái từng use case

### USER

| UC | Trạng thái | Cần sửa trong tài liệu hoặc code |
|---|---|---|
| U01 Đăng ký, đăng nhập | Khớp | Nên ghi rõ: chưa xác thực email, chưa giới hạn số lần đăng nhập sai |
| U02 Phiên đăng nhập | Khớp | Frontend chưa có nút đăng xuất mọi thiết bị |
| U03 Profile | Khớp | |
| U04 Catalog | Khớp | Mới ở mức sản phẩm, chưa tới từng nick (L6) |
| U05 Giỏ hàng | Khớp | Trigger thiếu `POST /cart/items`. Giỏ lưu theo variant, không theo nick |
| U06 Yêu thích | Khớp | Frontend chưa gọi |
| U07 Lượt xem | Khớp | |
| U08 Checkout ví | Khớp | Chỉ hỗ trợ hàng giao tự động. Phạm vi sản phẩm/mùa/gói của voucher chưa được áp dụng |
| U09 Đơn hàng | Khớp | Thiếu `inventoryItemId` trong response (L4) |
| U10 Ví và ledger | Khớp | |
| U11 Nạp SePay | Khớp | Webhook thật là `POST /payments/sepay/webhook`. Chuyển sai số tiền vẫn cộng theo số thực nhận. Không có mã thì `IGNORED`, mã lạ thì `NEEDS_REVIEW` |
| U12 Nạp thủ công | Chưa có | Spec 005 US6 |
| U13 Ticket | Khớp | Khách chưa có giao diện |
| U14 Bảo hành | Lệch | L4, L5. Không có ngày hết hạn thì được bảo hành vô thời hạn |
| U15 Buff | Lệch | L1. Trigger đúng: `POST /buff-tuong-tac/campaigns/:campaignId/requests`. Khách nhập link cần buff, không phải "mã mời game" |
| U16 Đánh giá nick | Lệch | L5, L6. `GET /products/{id}/inventory-items` chưa có. Mua nhiều nick trong một dòng chỉ đánh giá được một |
| U17 Partner API | Chưa có | Spec 007, 0/19 task |

### ADMIN

| UC | Trạng thái | Cần sửa trong tài liệu hoặc code |
|---|---|---|
| A01 Tài khoản, vai trò | Lệch | Tạo, sửa, xóa tài khoản chưa ghi audit. Vai trò chỉ xem được |
| A02 Danh mục | Khớp | |
| A03 Sản phẩm, variant | Khớp | |
| A04 Kho | Lệch | L6 |
| A05 Voucher | Khớp | |
| A06 Đơn hàng | Lệch | L3 |
| A07 Hoàn tiền | Khớp | L9. Không trả lại lượt voucher, cần chốt có trả hay không |
| A08 Ledger, giao dịch | Khớp | |
| A09 Duyệt nạp thủ công | Chưa có | Sửa lỗi chữ `MANAL_DEPOSIT` thành `MANUAL_DEPOSIT` |
| A10 Tool ngoài | Lệch | Quản lý được cấu hình nhưng Buff không dùng; Buff đọc API key từ biến môi trường |
| A11 Ticket | Khớp | |
| A12 Bảo hành | Lệch | Có thể đưa `APPROVED` về `REQUESTED`. Chưa kiểm tra nick thay thế cùng loại. Chưa có nhánh hoàn tiền |
| A13 Dashboard | Lệch | Có doanh thu, chưa có giá vốn và lợi nhuận |
| A14 Audit log | Khớp | Chỉ thấy thao tác của module có ghi audit |
| A15 Cài đặt | Chưa có | Mới có service nội bộ, chưa có API |
| A16 Chặn IP | Chưa có | Spec 005 US7 |
| A17 Điều chỉnh số dư | Khớp | |
| A18 Nhật ký | Lệch | Mới ghi đăng nhập và đăng xuất; chưa ghi mua, nạp, đổi mật khẩu |
| A19 Thành viên | Lệch | Đã thu hồi được phiên. Thiếu `walletBalance`, `totalDeposited`, `lastActiveAt` |
| A20 Khuyến mãi nạp | Chưa có | Spec 005 US8 |
| A21 Kho hàng loạt | Chưa có | Spec 005 US9 |
| A22 Campaign | Lệch | Thao tác ghi nằm ở `/campaigns`, chỉ danh sách ở `/admin/campaigns`. Chưa ghi audit |
| A23 Đối soát partner | Chưa có | Spec 007 |
| A24 Nội dung, giao diện | Chưa có | Gộp 5 nghiệp vụ khác nhau, nên tách |

### HỆ THỐNG

| UC | Trạng thái | Cần sửa trong tài liệu hoặc code |
|---|---|---|
| S01 Webhook SePay | Lệch | Trigger sai: gửi SePay vào `/callbacks/payment-providers/:provider` sẽ nhận `400`. SePay dùng `Apikey`; HMAC dành cho nhà cung cấp khác |
| S02 Outbox | Chưa có | Có bảng và service, nhưng không nơi nào ghi sự kiện và không có worker xử lý |
| S03 Gọi tool | Lệch | Buff gọi TangTuongTac qua hàng đợi và hỏi trạng thái mỗi 30 giây, không qua `IntegrationService` |

## 3. Use case đang thiếu

| Đề xuất | Nội dung | Code hiện tại |
|---|---|---|
| UC-U18 | Thanh toán đơn bằng QR SePay, chờ 15 phút | Có backend, frontend nối sai (L2) |
| UC-U19 | Mua không cần đăng nhập, xác thực OTP | Chưa chạy được (L7) |
| UC-U20 | Hoàn Phí 247: kết nối, đơn, rút tiền, giới thiệu | Có backend và frontend |
| UC-A25 | Xử lý giao dịch SePay cần xem xét; hoàn tiền khi khách chuyển sai hoặc trễ | Giao dịch của đơn QR chỉ đánh dấu bỏ qua được, chưa có chỗ ghi khoản đã hoàn |
| UC-A26 | Đối soát ví, admin tự cộng ví | Có backend |
| UC-A27 | Mùa, gói sản phẩm, phạm vi voucher | Có backend |
| UC-A28 | Nhập hàng, lợi nhuận, bán thử | Có backend, dữ liệu chưa tự cập nhật từ đơn |
| UC-S04 | Tự hủy đơn QR quá hạn, nhả kho | Có backend |
| UC-S05 | Giao hàng tự động sau khi nhận tiền | Có backend; chưa gửi email |
| UC-S06 | Cập nhật trạng thái buff từ nhà cung cấp | Có backend; chưa hoàn tiền khi thất bại |

## 4. Cam kết cuối tài liệu chưa đúng

| Tài liệu viết | Thực tế |
|---|---|
| Mọi UC trả `{success,data,message,errorCode}` | Đánh giá, OTP, coupon, nhập hàng, lợi nhuận và thao tác ghi của mùa, gói chưa theo |
| Mọi thao tác ghi của admin có audit | Campaign, coupon, mùa, gói, nhập hàng, lợi nhuận và tạo/sửa/xóa tài khoản chưa có |
| Idempotency cho tiền và hàng | Có ở ví, nạp, checkout; hoàn tiền còn L9; buff chưa có |

## 5. Quyết định cần chủ shop chốt

| Mã | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | Buff thu tiền lúc nào? | Trừ ví lúc đặt, tự hoàn phần thất bại vào ví. Cần bổ sung BIZ-16 vì quy tắc này không cho hoàn vào ví |
| Q2 | Khách chọn đúng nick hay nhận nick bất kỳ? | Chọn đúng nick, theo REQ-02 |
| Q3 | Có cho mua không cần đăng nhập? | Tạm bỏ ở bản đầu; hiện chưa gửi được email |
| Q4 | Bảo hành được hoàn tiền không? | Có, khi hết nick thay thế; ghi nhận qua UC-A07 |
| Q5 | Khách chuyển sai số tiền hoặc trễ ở đơn QR thì sao? | Admin chuyển trả và ghi mã giao dịch ngân hàng |
| Q6 | Giá vốn theo từng nick hay theo lô? | Theo từng nick, như spec 005 |
| Q7 | Buff dùng cấu hình tool trong admin hay biến môi trường? | Dùng cấu hình trong admin để đổi key không cần triển khai lại |

Ngoài ra, hai tài liệu đang mâu thuẫn về hoàn tiền: BIZ-16 nói không cộng ví, còn `DIRECT_PAYMENT_FEATURE.md` nói đơn trả bằng ví thì cộng lại ví. Code đang theo BIZ-16.

## 6. Thứ tự đề xuất

1. Chặn mất tiền: L1, L2, L3, L9.
2. Sửa luồng sau mua: L4, L5, L8.
3. Chốt Q1–Q7, rồi sửa tài liệu use case theo mục 2 và 3.
4. Làm L6, sau đó các use case "Chưa có" theo spec 005 rồi 007.
