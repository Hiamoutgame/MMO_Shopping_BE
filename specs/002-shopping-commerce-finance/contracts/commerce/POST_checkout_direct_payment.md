# Checkout với Thanh Toán Trực Tiếp (Direct Payment)

## Endpoint

- Method: `POST`
- URL: `/api/v1/checkout/direct`
- Module: `commerce`
- Auth: `User` (optional - guest với email verification)
- User story: `US-USR-12A`
- **Status**: 🚧 TO BE IMPLEMENTED

## Mô tả

Thanh toán giỏ hàng qua chuyển khoản trực tiếp (SePay QR), không cần nạp ví trước. Đơn hàng ở trạng thái `PENDING` chờ thanh toán, sau 15 phút tự động hủy nếu chưa nhận được tiền.

Khác với `/checkout` (wallet-based - đã implement), endpoint này:
- Không cộng hay trừ bất kỳ ví nào, kể cả ví admin/shop (BR-DC-08)
- Tạo đơn trạng thái `PENDING` → `PAID` → `COMPLETED`
- Trả về payment link + QR SePay
- Giao hàng qua email sau khi thanh toán thành công
- Có job polling kiểm tra trạng thái thanh toán

## Request

### Path params

Không có.

### Query params

Không có.

### Body

```json
{
  "cartId": "uuid", // Optional
  "voucherCode": "string", // Optional, max 50 chars
  "email": "string", // Required nếu guest, optional nếu đã đăng nhập
  "paymentMethod": "SEPAY_DIRECT" // Required
}
```

**Validation**:
- `email`: Bắt buộc nếu user chưa có email trong account
- `paymentMethod`: Chỉ hỗ trợ `SEPAY_DIRECT` trong phase 1
- Không nhận `sellerId`, giá từ frontend

### Headers

- `Authorization: Bearer <accessToken>` - Optional (hỗ trợ guest checkout)
- `Idempotency-Key` - **Required** (chống tạo đơn trùng)

## Response

### Success `201` - Order Created, Awaiting Payment

```json
{
  "success": true,
  "data": {
    "order": {
      "id": "uuid",
      "status": "PENDING",
      "paymentStatus": "PENDING",
      "totalAmount": "1000000.00",
      "expiresAt": "2026-12-06T10:45:00Z"
    },
    "payment": {
      "provider": "SEPAY",
      "paymentCode": "MMO9X7K3L2P1Q4",
      "qrImageUrl": "https://img.vietqr.io/...",
      "bankAccount": {
        "bankCode": "MB",
        "accountNumber": "0123456789",
        "accountHolder": "CONG TY MMO SHOP",
        "amount": "1000000",
        "transferContent": "MMO9X7K3L2P1Q4"
      },
      "expiresAt": "2026-12-06T10:45:00Z"
    },
    "pollUrl": "/api/v1/orders/{orderId}/payment-status"
  },
  "message": "Vui lòng chuyển khoản trong 15 phút.",
  "errorCode": null
}
```

### Success `200` - Idempotency Replay

Nếu `Idempotency-Key` đã xử lý, trả lại order + payment info đã tạo.

### Error Codes

- `VALIDATION_ERROR` - Dữ liệu không hợp lệ
- `DIRECT_PAYMENT_DISABLED` - Thanh toán trực tiếp đang tắt (`DIRECT_PAYMENT_ENABLED=false`)
- `EMAIL_REQUIRED` - Guest checkout cần email
- `EMAIL_VERIFICATION_REQUIRED` - Email chưa verify (send OTP)
- `CART_EMPTY` - Giỏ hàng trống
- `INVENTORY_NOT_AVAILABLE` - Một tài khoản trong giỏ không còn bán (400); hệ thống không cấp tài khoản khác thay thế (spec 008)
- `VOUCHER_INVALID` - Voucher không hợp lệ
- `IDEMPOTENCY_REPLAYED` - Request trùng lặp

## Business Rules

### BR-DC-01: Email Verification for Guest/New User

**Given**: User chưa có email verified trong account  
**When**: Checkout với direct payment  
**Then**: 
1. Response trả `EMAIL_VERIFICATION_REQUIRED`
2. Gửi OTP về email
3. User gọi `POST /verify-email-otp` với OTP
4. Retry checkout với cùng `Idempotency-Key`

### BR-DC-02: Order Timeout (15 phút)

**Given**: Order với `paymentStatus = PENDING`  
**When**: 15 phút không nhận được webhook từ SePay  
**Then**:
1. Job `PaymentTimeoutWorker` đánh dấu order `CANCELLED`
2. Inventory item trở về `AVAILABLE` (nếu đã reserve)
3. Giỏ hàng không bị xóa (user có thể checkout lại)

### BR-DC-03: Inventory Reservation

**Given**: Checkout direct payment thành công  
**When**: Tạo order  
**Then**:
1. Đúng các tài khoản trong giỏ chuyển `AVAILABLE` → `RESERVED` (khóa theo `inventoryItemId`, không chọn theo thứ tự nhập; spec 008)
2. Set `reservedUntil = now() + 15 minutes`
3. Link với order: `orderItemId = order_item.id`

**When**: Payment timeout  
**Then**: Inventory về `AVAILABLE`, clear `orderItemId`, `reservedUntil`

### BR-DC-04: Payment Webhook Processing

**Given**: Webhook từ SePay với payment code  
**When**: Match với order `PENDING`  
**Then**:
1. Cập nhật `paymentStatus = PAID`
2. Inventory `RESERVED` → `SOLD`
3. Không cộng/trừ ví nào, không tạo `WalletTransaction` (BR-DC-08)
4. Worker giao hàng: khách xem tài khoản ở `GET /orders/{id}`. Email giao hàng chờ cấu hình SMTP (spec 005 US4)
5. Trigger notification (loop animation)
6. Order chuyển `PENDING` → `PROCESSING` → `COMPLETED`

Nếu các tài khoản đang giữ không khớp các dòng của đơn, giao dịch chuyển `NEEDS_REVIEW` với lý do `DIRECT_PAYMENT_INVENTORY_UNAVAILABLE` và đơn giữ nguyên.

Khi đơn thành `PAID`, chỉ các dòng giỏ của đúng những tài khoản đã mua bị xóa. Tài khoản khách thêm vào giỏ trong lúc chờ chuyển khoản vẫn còn.

Một giao dịch ngân hàng khác cho đơn đã trả tiền chuyển `NEEDS_REVIEW` với lý do `DIRECT_PAYMENT_ALREADY_PROCESSED`, để admin chuyển trả lại khách. SePay gửi lại cùng một giao dịch thì không xử lý lần hai.

### BR-DC-05: Price Snapshot

Giống wallet checkout:
- Snapshot giá tại thời điểm tạo order
- Giá không đổi dù giá tài khoản (`InventoryItem.price`) thay đổi sau đó

### BR-DC-06: Voucher Application

Giống wallet checkout:
- Validate voucher trước khi tạo order
- Lock voucher redemption trong transaction
- Trừ `usageLimit` và `perAccountLimit`

### BR-DC-07: Concurrent Checkout Protection

**Given**: 2 users checkout cùng 1 inventory item cuối  
**When**: Cả 2 gọi đồng thời  
**Then**:
1. User thứ nhất reserve thành công
2. User thứ hai nhận `INVENTORY_NOT_AVAILABLE`

### BR-DC-08: Không đụng ví

SePay Direct trả cho đúng 1 đơn, tách hẳn khỏi luồng nạp ví dù dùng chung webhook và tiền tố mã.

- Không cộng hay trừ ví người mua, ví admin hoặc ví shop. `payment_webhook_events.wallet_transaction_id` để trống.
- Hệ thống tìm đơn theo mã thanh toán trước. Không có đơn nào khớp thì mới xét mã nạp ví.
- Mã tìm được luôn lưu vào `payment_webhook_events.payment_code`, kể cả khi mã chỉ nằm trong nội dung chuyển khoản. Đối soát bằng cách khớp cột này với `orders.payment_code`.

## Transaction Flow

```
POST /checkout/direct (Idempotency-Key)
         ↓
BEGIN TRANSACTION
  ├─ Validate cart, voucher, inventory
  ├─ Create Order (status: PENDING, paymentStatus: PENDING)
  ├─ Create OrderItems (snapshot price)
  ├─ Reserve Inventory (AVAILABLE → RESERVED, 15 min)
  ├─ Apply VoucherRedemption (if any)
  ├─ Generate Payment Code (SePay)
  └─ Save Idempotency Record
COMMIT
         ↓
Return: Order + Payment Info + QR
```

## Webhook Flow

```
Webhook: POST /payments/sepay/webhook
         ↓
Verify Authorization Header
         ↓
Extract Payment Code
         ↓
BEGIN TRANSACTION (FOR UPDATE)
  ├─ Find Order by payment code
  ├─ Check paymentStatus = PENDING
  ├─ Update paymentStatus = PAID
  ├─ Inventory: RESERVED → SOLD
  ├─ Save payment code on webhook event (no wallet change)
  ├─ Update Order: PENDING → PROCESSING
COMMIT
         ↓
Queue: Send Email Delivery Job
Queue: Trigger Loop Animation Notification
         ↓
Background: Update Order → COMPLETED
```

## Polling Endpoint

Frontend có thể poll để check payment status:

**GET** `/api/v1/orders/{orderId}/payment-status`

Response:
```json
{
  "success": true,
  "data": {
    "orderId": "uuid",
    "paymentStatus": "PENDING" | "PAID" | "FAILED",
    "orderStatus": "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED",
    "paidAt": "2026-12-06T10:40:00Z" // null if not paid
  }
}
```

## Idempotency

**Required**: Client phải gửi `Idempotency-Key`

**Behavior**:
- Lần 1: Tạo order mới, trả `201`
- Lần 2+: Trả lại order đã tạo, trả `200` (không tạo order mới)
- Nếu order đã `PAID`/`COMPLETED`: Trả thông tin đầy đủ
- Nếu order `CANCELLED`: Có thể tạo order mới với key khác

## Email Delivery

Sau khi payment thành công, job `OrderDeliveryWorker` gửi email:

**Subject**: `[MMO Shop] Đơn hàng #{orderId} - Thông tin tài khoản`

**Body**:
```
Xin chào,

Đơn hàng #{orderId} đã được thanh toán thành công!

Thông tin tài khoản:

[OrderItem 1]
- Sản phẩm: Acc TikTok 10K Follow
- Username: tiktok_user123
- Password: Pass@123456
- Ghi chú: Đã verify email

[OrderItem 2]
- Sản phẩm: Thẻ cào Viettel 100K
- Mã thẻ: 123456789012
- Serial: 987654321098

Cảm ơn bạn đã mua hàng!
```

## Loop Animation Notification

Sau khi order `COMPLETED`, push event tới notification service:

```json
{
  "type": "ORDER_COMPLETED",
  "data": {
    "customerName": "Khách hàng", // Không dùng email hay tên thật: dữ liệu này hiện công khai
    "productName": "Acc TikTok 10K Follow",
    "amount": "500000"
  },
  "displayDuration": 5000
}
```

Frontend hiển thị animation trượt dưới màn hình homepage.

## Implementation Checklist

- [ ] DTO: `CheckoutDirectDto` (cartId, voucherCode, email, paymentMethod)
- [ ] Service: `CommerceService.checkoutDirect()`
- [ ] Controller: `POST /checkout/direct`
- [ ] Enum: Thêm `PaymentMethod.SEPAY_DIRECT`
- [ ] Entity: Thêm `Order.paymentMethod`, `Order.expiresAt`
- [ ] Job: `PaymentTimeoutWorker` (cron every 1 minute)
- [ ] Job: `OrderDeliveryWorker` (queue-based)
- [ ] Service: `NotificationService.pushLoopAnimation()`
- [ ] Endpoint: `GET /orders/{id}/payment-status` (polling)
- [ ] Email template: Order delivery
- [ ] Integration: SePay webhook handling for direct payment
- [ ] Test: Concurrency test (2 users, 1 item)
- [ ] Test: Timeout test (order auto-cancel sau 15 phút)
- [ ] Test: Idempotency test (replay order creation)

## Related Endpoints

- `POST /verify-email-otp` - Verify email cho guest checkout (TO BE IMPLEMENTED)
- `POST /checkout` - Wallet-based checkout (ĐÃ CÓ)
- `POST /payments/sepay/webhook` - SePay webhook (ĐÃ CÓ, cần mở rộng)
- `GET /orders/{id}` - Chi tiết đơn (ĐÃ CÓ)

## Migration Required

Thêm columns vào bảng `orders`:
```sql
ALTER TABLE orders ADD COLUMN payment_method VARCHAR(50);
ALTER TABLE orders ADD COLUMN expires_at TIMESTAMPTZ;
CREATE INDEX idx_orders_expires_at ON orders(expires_at) WHERE payment_status = 'PENDING';
```

## Configuration

Env variables:
```
DIRECT_PAYMENT_TIMEOUT_MINUTES=15
DIRECT_PAYMENT_ENABLED=true
NOTIFICATION_LOOP_ANIMATION_ENABLED=true
```

---

**Created**: 2026-12-06  
**Status**: Specification - Awaiting implementation  
**Related**: POST_checkout.md (wallet-based)
