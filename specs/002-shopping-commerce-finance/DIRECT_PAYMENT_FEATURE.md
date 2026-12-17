# Feature: Direct Payment Checkout (Thanh Toán Trực Tiếp)

**Status**: 🚧 Specification Complete - Ready for Implementation  
**Created**: 2026-12-06  
**Priority**: P1 (Core revenue flow)

## Overview

Bổ sung phương thức thanh toán trực tiếp vào hệ thống, cho phép khách hàng thanh toán qua SePay QR mà không cần nạp ví trước. Đơn hàng chờ thanh toán 15 phút, sau đó tự động hủy nếu chưa nhận được tiền.

## Motivation

**Hiện tại** (Wallet-based):
- User phải nạp ví trước → Thanh toán nhanh
- Ưu: Instant delivery, đơn giản
- Nhược: Phức tạp cho lần đầu, tiền nằm trong ví

**Mong muốn** (Direct payment):
- User thanh toán trực tiếp trong checkout → Nhận hàng qua email
- Ưu: UX tốt hơn cho first-time buyer, không giữ tiền
- Nhược: Phức tạp hơn (timeout, polling, jobs)

**Giải pháp**: Hỗ trợ **CẢ HAI** phương thức, user tự chọn.

### Ranh giới với ví

Ví và SePay Direct là hai cơ chế thanh toán riêng, chỉ giống nhau ở popup QR.

| | Ví | SePay Direct |
|---|---|---|
| QR dùng để | Nạp tiền vào số dư | Trả cho đúng 1 đơn |
| Khi nhận tiền | Cộng số dư, ghi `WalletTransaction` | Đơn thành `PAID` và giao hàng |
| Khi mua hàng | Trừ số dư | Không đụng số dư |
| Ví bị ảnh hưởng | Ví của khách | Không ví nào, kể cả ví admin/shop |
| Hoàn tiền | Cộng lại ví khách | Admin chuyển khoản tay, hệ thống ghi nhận |
| Đối soát qua | `wallet_transactions` | `payment_webhook_events.payment_code` khớp `orders.payment_code` |

## User Flow Comparison

### Wallet-Based (Current ✅)

```
Nạp ví → Chọn hàng → POST /checkout
                            ↓
                    Transaction (atomic):
                    - Trừ ví
                    - Lock inventory → SOLD
                    - Tạo đơn COMPLETED
                    - Ghi ledger
                            ↓
                    Response: Order + Payload ngay
```

### Direct Payment (New 🚧)

```
Chọn hàng → POST /checkout/direct
                   ↓
            Transaction:
            - Reserve đúng các tài khoản trong giỏ (15 min, theo inventoryItemId)
            - Tạo đơn PENDING
            - Tạo payment code
                   ↓
            Response: QR + Payment info
                   ↓
      User chuyển khoản (ngoài hệ thống)
                   ↓
            Webhook từ SePay
                   ↓
            Transaction:
            - Update PENDING → PAID → COMPLETED
            - Inventory RESERVED → SOLD
            - Không cộng/trừ ví nào, không ghi WalletTransaction
            - Xóa khỏi giỏ đúng các dòng tài khoản đã mua
                   ↓
            Queue jobs:
            - Giao hàng: đơn thành COMPLETED, khách xem tài khoản ở chi tiết đơn
            - Email delivery (payload): chờ cấu hình SMTP (spec 005 US4)
            - Loop animation notification
```

## Architecture Components

### 1. API Endpoints (3 new)

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/checkout/direct` | POST | Tạo order + QR payment | 🚧 |
| `/orders/{id}/payment-status` | GET | Polling status | 🚧 |
| `/verify-email-otp` | POST | Guest email verify | 🚧 |

**Existing endpoints to modify**:
- `POST /payments/sepay/webhook` - Extend để handle direct payment orders

### 2. Database Changes

**Migration**: `AddDirectPaymentSupport`

```sql
-- Add columns to orders table
ALTER TABLE orders 
  ADD COLUMN payment_method VARCHAR(50),
  ADD COLUMN expires_at TIMESTAMPTZ;

-- Index for timeout job
CREATE INDEX idx_orders_pending_expires 
  ON orders(expires_at) 
  WHERE payment_status = 'PENDING' AND status = 'PENDING';

-- Index for webhook matching
CREATE INDEX idx_orders_payment_code 
  ON orders(payment_code);
```

**Entity changes**:
```typescript
// Order entity
paymentMethod?: PaymentMethod; // 'WALLET' | 'SEPAY_DIRECT'
expiresAt?: Date; // For direct payment only
paymentCode?: string; // Link to SePay transaction
```

### 3. Background Jobs (2 new)

**PaymentTimeoutWorker** (Cron: every minute)
```typescript
@Cron('*/1 * * * *') // Every 1 minute
async handlePaymentTimeouts() {
  // Find orders: PENDING + expires_at < now()
  // Khoá đơn, kiểm tra lại còn PENDING và đã quá hạn
  // Update to CANCELLED
  // Release inventory: RESERVED → AVAILABLE
  // Ghi log ứng dụng (không phải thao tác admin nên không vào admin_audit_logs)
}
```

**OrderDeliveryWorker** (Queue-based)
```typescript
@Process('deliver-order') // queue 'order-delivery'
async handleDelivery(job: Job<OrderDeliveryPayload>) {
  // Decrypt inventory payloads
  // Format email with account info
  // Send via EmailService
  // Mark order delivered
}
```

### 4. Services

**New services**:
- `EmailVerificationService` - OTP generation & validation
- `NotificationService.pushLoopAnimation()` - Homepage animations

**Modified services**:
- `CommerceService.checkoutDirect()` - New method
- `DepositService.handleWebhook()` - Extend cho direct payment
- `InventoryService.releaseReservation()` - Timeout handling

### 5. Queue System

**BullMQ queues**:
```typescript
// config/queue.config.ts
export const QUEUES = {
  ORDER_DELIVERY: 'order-delivery',
  NOTIFICATION: 'notification',
  EMAIL: 'email',
};
```

**Redis keys**:
```
otp:{email} = {code, attempts, createdAt} TTL 10min
payment-status:{orderId} = {status, paidAt} TTL 5sec (cache)
otp_rate_limit:{email} = count TTL 1hour
```

## Business Rules Summary

| Rule | Description |
|------|-------------|
| BR-DC-01 | Email verification required for guest |
| BR-DC-02 | 15-minute payment timeout → auto cancel |
| BR-DC-03 | Inventory reservation with timeout |
| BR-DC-04 | Webhook processing → giao hàng trong chi tiết đơn; email sau khi có SMTP |
| BR-DC-05 | Price snapshot at checkout time |
| BR-DC-06 | Voucher validation same as wallet |
| BR-DC-07 | Concurrent checkout protection (last item) |
| BR-DC-08 | Không cộng/trừ bất kỳ ví nào; đối soát theo mã thanh toán |
| BR-DC-09 | Hoàn tiền: admin chuyển khoản tay, nhập lý do và mã giao dịch; không hoàn vào ví |

## Security Considerations

1. **Idempotency**: Required `Idempotency-Key` cho checkout
2. **Email verification**: OTP brute-force protection (max 5 attempts)
3. **Payment code**: Cryptographically secure random (12 chars)
4. **Webhook auth**: Existing SePay signature verification
5. **Payload encryption**: Existing inventory encryption
6. **Rate limiting**: Polling (20/min), OTP send (3/hour)

## Testing Strategy

### Unit Tests
- [ ] `CommerceService.checkoutDirect()`
- [ ] `EmailVerificationService.sendOTP/verifyOTP()`
- [ ] `PaymentTimeoutWorker.handleTimeouts()`
- [ ] `OrderDeliveryWorker.formatEmail()`

### Integration Tests
- [ ] Full checkout flow: cart → QR → webhook → email
- [ ] Timeout scenario: Order cancels after 15 min
- [ ] Idempotency: Replay checkout request
- [ ] Concurrency: 2 users checkout last item
- [ ] OTP flow: Send → Verify → Checkout

### E2E Tests
- [ ] Guest checkout with email verification
- [ ] User checkout with existing account
- [ ] Payment timeout UI flow
- [ ] Polling + redirect on payment success

## Implementation Plan

### Phase 1: Core Checkout (Week 1)
- [ ] Database migration
- [ ] `POST /checkout/direct` endpoint
- [ ] DTO, entities, enums
- [ ] Basic transaction flow (no timeout yet)
- [ ] Unit tests

### Phase 2: Jobs & Timeout (Week 1-2)
- [ ] `PaymentTimeoutWorker` cron job
- [ ] `OrderDeliveryWorker` queue
- [ ] BullMQ setup
- [ ] Email template
- [ ] Integration tests

### Phase 3: Email Verification (Week 2)
- [ ] `POST /verify-email-otp` endpoint
- [ ] `EmailVerificationService`
- [ ] Redis OTP storage
- [ ] Rate limiting
- [ ] Security tests

### Phase 4: Polling & Notifications (Week 2-3)
- [ ] `GET /orders/{id}/payment-status`
- [ ] Caching layer
- [ ] `NotificationService` for loop animations
- [ ] Frontend integration guide

### Phase 5: Webhook Integration (Week 3)
- [ ] Extend `DepositService.handleWebhook()`
- [ ] Order matching by payment code
- [ ] Trigger delivery job
- [ ] E2E webhook test

### Phase 6: Testing & Polish (Week 3-4)
- [ ] Full integration test suite
- [ ] Load testing (polling endpoint)
- [ ] Security audit
- [ ] Documentation

## Configuration

**Environment variables**:
```bash
# Feature flags
DIRECT_PAYMENT_ENABLED=true
NOTIFICATION_LOOP_ANIMATION_ENABLED=true

# Timeouts
DIRECT_PAYMENT_TIMEOUT_MINUTES=15
OTP_EXPIRY_MINUTES=10

# Rate limits
OTP_MAX_ATTEMPTS=5
OTP_MAX_SEND_PER_HOUR=3
PAYMENT_STATUS_POLL_MAX_PER_MINUTE=20

# Queue
REDIS_QUEUE_HOST=localhost
REDIS_QUEUE_PORT=6379
```

## Rollout Strategy

1. **Week 1-3**: Development & testing
2. **Week 4**: Deploy to staging, internal testing
3. **Week 5**: Beta release (10% traffic)
4. **Week 6**: Monitor metrics, fix bugs
5. **Week 7**: Full rollout (100% traffic)

**Success metrics**:
- Conversion rate increase (target: +15%)
- Average order value
- Timeout rate (target: <5%)
- Webhook success rate (target: >99%)

## Rollback Plan

If critical issues detected:
1. Set `DIRECT_PAYMENT_ENABLED=false` (kill switch)
2. Frontend hides "Direct Payment" option
3. All existing pending orders still processed
4. Users fall back to wallet-based checkout

## Documentation Deliverables

- [x] API contracts (3 files created)
- [x] Feature overview (this file)
- [ ] Admin guide: Handling failed payments
- [ ] Developer guide: Webhook testing locally
- [ ] Frontend integration guide: Polling patterns

## Questions for Review

1. **Timeout duration**: 15 phút có phù hợp? (Standard bank transfer time)
2. **Email delivery**: Gửi ngay hay chờ order COMPLETED?
3. **Loop animation**: Hiển thị cho tất cả hay opt-in?
4. **Guest orders**: Lưu vào account sau khi đăng ký không?
5. **Refund policy**: Đã chốt 14/12/2026. Admin chuyển khoản tay, hệ thống chỉ ghi nhận (BR-DC-09).

---

**Files Created**:
1. `specs/002-shopping-commerce-finance/contracts/commerce/POST_checkout_direct_payment.md`
2. `specs/002-shopping-commerce-finance/contracts/commerce/GET_orders_id_payment_status.md`
3. `specs/002-shopping-commerce-finance/contracts/identity/POST_verify_email_otp.md`
4. `specs/002-shopping-commerce-finance/DIRECT_PAYMENT_FEATURE.md` (this file)

**Next Steps**:
1. Review specifications với stakeholders
2. Estimate development time
3. Create implementation tasks in tasks.md
4. Begin Phase 1 development

**Author**: Kiro Agent  
**Review Status**: ⏳ Awaiting approval
