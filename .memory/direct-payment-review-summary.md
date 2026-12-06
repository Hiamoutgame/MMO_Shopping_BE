# 📋 Tài Liệu Direct Payment - Sẵn Sàng Review

**Ngày tạo**: 2026-12-06  
**Người tạo**: Kiro Agent  
**Trạng thái**: ⏳ Chờ review

---

## Tổng Quan

Tôi đã tạo **specification đầy đủ** cho tính năng Direct Payment theo yêu cầu của bạn. Tài liệu bao gồm 4 files trong folder `specs/002-shopping-commerce-finance/`.

## Files Đã Tạo

### 1. **DIRECT_PAYMENT_FEATURE.md** (File chính)

**Nội dung**: 
- So sánh 2 phương thức thanh toán (Wallet vs Direct)
- Architecture tổng quan (API, DB, Jobs, Services)
- Business rules (7 rules)
- Implementation plan (6 phases, 3-4 tuần)
- Security considerations
- Testing strategy
- Rollout plan

**📍 Đọc file này trước** để hiểu tổng quan.

### 2. **contracts/commerce/POST_checkout_direct_payment.md**

**Endpoint**: `POST /api/v1/checkout/direct`

**Features**:
- Tạo order trạng thái PENDING
- Reserve inventory 15 phút
- Trả về QR + payment info
- Hỗ trợ guest checkout (với email verification)
- Idempotency required

**Business rules**: 7 rules (BR-DC-01 đến BR-DC-07)

### 3. **contracts/commerce/GET_orders_id_payment_status.md**

**Endpoint**: `GET /api/v1/orders/{orderId}/payment-status`

**Features**:
- Frontend polling để check payment status
- Public access với payment code (không cần login)
- Cache 5 seconds
- Rate limit 20 requests/minute

**Use case**: User scan QR → chuyển khoản → quay lại web → auto redirect khi paid

### 4. **contracts/identity/POST_verify_email_otp.md**

**Endpoint**: `POST /api/v1/verify-email-otp`

**Features**:
- Gửi OTP 6 số qua email (10 phút expire)
- Brute-force protection (max 5 attempts)
- Rate limiting (max 3 send/hour)
- Trả về verification token (JWT 1 hour)

**Use case**: Guest checkout cần verify email trước khi thanh toán

---

## Kiến Trúc Tổng Quan

```
┌─────────────────────────────────────────────────┐
│          Frontend (User Action)                  │
└──────────────┬──────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────┐
│  POST /checkout/direct (Idempotency-Key)        │
│  - Validate cart, voucher                       │
│  - Reserve inventory (AVAILABLE → RESERVED)     │
│  - Create order (PENDING)                       │
│  - Generate payment code                        │
│  - Return QR + payment info                     │
└──────────────┬──────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────┐
│         User Chuyển Khoản (Outside)             │
│         (Scan QR, chuyển tiền qua ngân hàng)   │
└──────────────┬──────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────┐
│  Webhook: POST /payments/sepay/webhook          │
│  - Match payment code → order                   │
│  - Update paymentStatus: PENDING → PAID         │
│  - Inventory: RESERVED → SOLD                   │
│  - Queue email delivery job                     │
└──────────────┬──────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────┐
│  Background Jobs                                 │
│  1. OrderDeliveryWorker                         │
│     - Decrypt inventory payload                 │
│     - Send email with account info              │
│     - Update order → COMPLETED                  │
│                                                  │
│  2. PaymentTimeoutWorker (Cron 1 min)          │
│     - Find orders: expires_at < now()           │
│     - Cancel order                              │
│     - Release inventory → AVAILABLE             │
│                                                  │
│  3. NotificationService                         │
│     - Push loop animation (homepage)            │
└─────────────────────────────────────────────────┘
```

---

## Điểm Cần Review

### 1. Thời Gian Timeout

**Hiện tại**: 15 phút  
**Lý do**: Thời gian chuẩn để user scan QR → chuyển khoản

**Câu hỏi**: 15 phút có phù hợp không? Cần tăng/giảm?

### 2. Email Delivery Timing

**Option A**: Gửi ngay khi paymentStatus = PAID  
**Option B**: Chờ order = COMPLETED (sau khi verify inventory)

**Câu hỏi**: Chọn option nào?

### 3. Guest Checkout Persistence

**Scenario**: Guest checkout → Sau đó đăng ký account

**Câu hỏi**: Tự động link order cũ vào account mới không? (Via email matching)

### 4. Loop Animation

**Hiện tại**: Hiển thị cho tất cả visitors

**Câu hỏi**: 
- Có cần setting ẩn/hiện không?
- Có cần giới hạn tần suất (ví dụ: max 1 lần/10s)?

### 5. Refund Policy

**Wallet-based**: Hoàn tiền vào ví  
**Direct payment**: Hoàn về đâu?

**Options**:
- A: Hoàn vào ví (bắt buộc tạo account)
- B: Hoàn về bank account (cần thông tin bank)
- C: Chỉ cho voucher/credit

**Câu hỏi**: Chọn policy nào?

---

## Database Changes Required

```sql
-- Migration: AddDirectPaymentSupport

ALTER TABLE orders 
  ADD COLUMN payment_method VARCHAR(50),
  ADD COLUMN expires_at TIMESTAMPTZ,
  ADD COLUMN payment_code VARCHAR(50);

CREATE INDEX idx_orders_pending_expires 
  ON orders(expires_at) 
  WHERE payment_status = 'PENDING';

CREATE INDEX idx_orders_payment_code 
  ON orders(payment_code);
```

**Impact**: 
- Downtime: ~5 seconds (indexes có thể tạo CONCURRENTLY)
- Existing orders: Null values OK (chỉ direct payment mới dùng)

---

## Testing Checklist

### Critical Paths

- [ ] **Happy path**: Cart → Checkout → QR → Chuyển khoản → Webhook → Email → Done
- [ ] **Timeout**: Không thanh toán trong 15 phút → Order cancelled → Inventory released
- [ ] **Idempotency**: Retry checkout với cùng key → Trả lại order đã tạo
- [ ] **Concurrency**: 2 users checkout cùng 1 item cuối → 1 thành công, 1 fail
- [ ] **Guest flow**: Email verify OTP → Checkout thành công

### Edge Cases

- [ ] Webhook đến trước polling (race condition)
- [ ] Webhook đến sau timeout (late payment)
- [ ] User chuyển sai số tiền (mismatch handling)
- [ ] User chuyển khoản nhiều lần (duplicate prevention)
- [ ] Inventory bị xóa khi order đang PENDING

---

## Estimate Development Time

| Phase | Tasks | Time |
|-------|-------|------|
| 1. Core Checkout | Endpoint, DTO, entities | 2 days |
| 2. Jobs & Timeout | Cron, Queue, Worker | 2 days |
| 3. Email Verification | OTP service, Redis | 1.5 days |
| 4. Polling & Notification | Status endpoint, cache | 1.5 days |
| 5. Webhook Integration | Extend existing code | 1 day |
| 6. Testing & Polish | Unit, integration, e2e | 2 days |
| **Total** | | **10 days** (2 weeks) |

**Note**: Estimate cho 1 developer full-time.

---

## Dependencies

**External**:
- ✅ BullMQ (queue system) - Có sẵn?
- ✅ Redis (OTP + cache) - Có sẵn?
- ✅ Email service (NodeMailer?) - Có sẵn?
- ✅ SePay webhook - Đã có, cần extend

**Internal**:
- ✅ Idempotency system - Đã có
- ✅ Inventory locking - Đã có
- ✅ Audit logging - Đã có
- ⚠️ Notification service - **Cần tạo mới**

---

## Security Checklist

- [x] Idempotency-Key required (prevent double order)
- [x] OTP brute-force protection (max 5 attempts)
- [x] Rate limiting (polling, OTP send)
- [x] Payment code cryptographically secure
- [x] Webhook signature verification (existing)
- [x] Email enumeration prevention
- [x] Constant-time OTP comparison
- [x] Short-lived verification tokens (1 hour)

---

## Rollout Strategy

**Week 1-2**: Development  
**Week 3**: Internal testing  
**Week 4**: Beta (10% users)  
**Week 5**: Monitor & fix  
**Week 6**: Full rollout (100%)

**Kill switch**: `DIRECT_PAYMENT_ENABLED=false` (env var)

---

## Checklist Trước Khi Implement

- [ ] Review toàn bộ 4 files tài liệu
- [ ] Trả lời 5 câu hỏi phần "Điểm Cần Review"
- [ ] Approve architecture & database changes
- [ ] Confirm timeline (2 weeks)
- [ ] Assign developer
- [ ] Set up project tracking (Jira/Linear/etc)

---

## Làm Gì Tiếp Theo?

**Option 1**: Review tài liệu này → Feedback → Revise  
**Option 2**: Approve ngay → Tôi tạo implementation tasks  
**Option 3**: Muốn thay đổi gì → Cho tôi biết

---

## Files Location

```
specs/002-shopping-commerce-finance/
├── DIRECT_PAYMENT_FEATURE.md           ← 📖 Đọc đầu tiên
├── contracts/
│   ├── commerce/
│   │   ├── POST_checkout_direct_payment.md
│   │   └── GET_orders_id_payment_status.md
│   └── identity/
│       └── POST_verify_email_otp.md
```

**Command để xem**:
```bash
cd specs/002-shopping-commerce-finance
cat DIRECT_PAYMENT_FEATURE.md
```

---

**Trạng thái**: ✅ Specification hoàn tất  
**Next**: ⏳ Chờ bạn review và approve

Bạn muốn tôi giải thích thêm phần nào không?
