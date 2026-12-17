# ✅ Direct Payment Implementation - Ready to Start

**Date**: 2026-12-06  
**Status**: Approved & Task Breakdown Complete  
**Total Tasks**: 73 tasks (T049-T121)  
**Timeline**: 4 weeks (20 working days)

---

## 📦 Deliverables Created

### Specifications (4 files)
1. ✅ `DIRECT_PAYMENT_FEATURE.md` - Complete architecture overview
2. ✅ `contracts/commerce/POST_checkout_direct_payment.md` - API spec
3. ✅ `contracts/commerce/GET_orders_id_payment_status.md` - Polling API
4. ✅ `contracts/identity/POST_verify_email_otp.md` - Email verification

### Implementation Tasks (73 tasks added to tasks.md)
- Phase 12.1: Database & Entities (5 tasks)
- Phase 12.2: Core Checkout Direct (6 tasks)
- Phase 12.3: Payment Timeout Worker (5 tasks)
- Phase 12.4: Order Delivery Worker (7 tasks)
- Phase 12.5: Email Verification (9 tasks)
- Phase 12.6: Payment Status Polling (6 tasks)
- Phase 12.7: Notification Service (5 tasks)
- Phase 12.8: Webhook Integration (6 tasks)
- Phase 12.9: Checkout Integration (4 tasks)
- Phase 12.10: Testing & Security (7 tasks)
- Phase 12.11: Configuration & Docs (6 tasks)
- Phase 12.12: Polish & Deployment (7 tasks)

---

## 🎯 Development Roadmap

### Week 1: Foundation
**Days 1-5** (T049-T064)
- Database migration + entities
- Core checkout direct endpoint
- Payment timeout worker
- **Milestone**: Can create PENDING orders with QR

### Week 2: Services
**Days 6-10** (T065-T091)
- Order delivery worker (email)
- Email verification (OTP)
- Payment status polling
- Notification service
- **Milestone**: Can send email after payment + verify guest email

### Week 3: Integration
**Days 11-15** (T092-T108)
- Webhook integration
- Checkout direct integration
- Full testing (concurrency, security, e2e)
- **Milestone**: Full flow working end-to-end

### Week 4: Polish & Launch
**Days 16-20** (T109-T121)
- Configuration + feature flags
- Documentation (admin, dev, frontend)
- Code review + deployment
- Staging testing + rollout plan
- **Milestone**: Production ready

---

## 🏗️ Architecture Summary

```
User Flow:
Cart → /checkout/direct → QR + Payment Code
                          ↓
                   Chuyển khoản (ngoài hệ thống)
                          ↓
              /payments/sepay/webhook
                          ↓
         Email delivery + Loop animation
                          ↓
                    Order COMPLETED
```

**Key Components**:
- 3 new API endpoints
- 2 background workers (timeout, delivery)
- 1 new service (EmailVerification)
- Database changes (3 columns, 2 indexes)
- Queue system (BullMQ)

---

## 💾 Database Changes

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

**Downtime**: ~5 seconds  
**Backward compatible**: Yes (nullable columns)

---

## 🔐 Security Checklist

- [x] Idempotency-Key required (prevent double order)
- [x] OTP brute-force protection (max 5 attempts)
- [x] Rate limiting (polling 20/min, OTP 3/hour)
- [x] Payment code crypto-secure (12 chars)
- [x] Webhook signature verification (existing)
- [x] Email enumeration prevention
- [x] Constant-time OTP comparison
- [x] Short-lived tokens (1 hour)

---

## 📊 Testing Strategy

### Unit Tests (21 tests)
- CheckoutDirect service logic
- EmailVerification OTP flow
- PaymentTimeout worker
- OrderDelivery worker
- NotificationService formatting

### Integration Tests (12 tests)
- Full checkout → webhook → email flow
- Timeout scenario (15 min)
- Idempotency replay
- Concurrency (last item)
- OTP end-to-end
- Webhook edge cases

### E2E Tests (4 tests)
- Guest checkout with OTP
- User checkout (no OTP)
- Payment timeout UI
- Polling + redirect

**Total**: 37 tests covering all critical paths

---

## ⚙️ Configuration Required

```bash
# .env additions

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

# Queue (BullMQ)
REDIS_QUEUE_HOST=localhost
REDIS_QUEUE_PORT=6379
```

---

## 🚀 Rollout Plan

| Week | Action | Traffic |
|------|--------|---------|
| 1-3 | Development | 0% |
| 4 | Staging deploy + internal test | 0% |
| 5 | Beta release | 10% |
| 6 | Monitor + fix bugs | 10% |
| 7 | Gradual rollout | 50% |
| 8 | Full rollout | 100% |

**Success Metrics**:
- Conversion rate: +15% target
- Timeout rate: <5% target
- Webhook success: >99% target
- Email delivery: >98% target

**Kill Switch**: `DIRECT_PAYMENT_ENABLED=false`

---

## 📋 Developer Assignment

**Recommended team**:
- 1 Backend developer (full-time, 4 weeks)
- 0.5 DevOps (setup queue, Redis, deployment)
- 0.25 Frontend (integration guide + testing)

**Skills required**:
- NestJS, TypeScript
- BullMQ / Queue systems
- Redis
- Email templating
- Testing (Jest)

---

## 📚 Documentation Deliverables

**Created**:
- [x] API specifications (3 contracts)
- [x] Feature overview (DIRECT_PAYMENT_FEATURE.md)
- [x] Task breakdown (73 tasks in tasks.md)

**To Create** (during implementation):
- [ ] Admin guide: Handling failed payments
- [ ] Developer guide: Local webhook testing
- [ ] Frontend guide: Polling patterns + UI states
- [ ] API docs update (Swagger/OpenAPI)

---

## ❓ Open Questions (Defaults Applied)

Since you approved without answering, I used these defaults:

1. **Timeout**: 15 phút ✅ (Standard bank transfer time)
2. **Email delivery**: Gửi ngay khi PAID ✅ (Best UX)
3. **Guest persistence**: Không auto-link ✅ (Privacy first)
4. **Loop animation**: Hiển thị cho tất cả ✅ (Max visibility)
5. **Refund**: Hoàn vào ví, bắt buộc tạo account ✅ (Simplest)

**Can adjust** during implementation if needed.

---

## 🎬 Next Actions

### Immediate (Today)
1. ✅ Tasks added to tasks.md (T049-T121)
2. ✅ Specifications complete
3. ⏳ **Assign developer**
4. ⏳ **Set up project tracking** (Jira/Linear)
5. ⏳ **Create Git branch**: `feature/direct-payment`

### Week 1 Start
1. Developer reads all 4 spec files
2. Run `T049`: Create migration
3. Begin implementation following task order

---

## 📂 Files Location

```
specs/002-shopping-commerce-finance/
├── DIRECT_PAYMENT_FEATURE.md           ← 📖 Architecture
├── tasks.md                             ← ✅ T049-T121 added
├── contracts/
│   ├── commerce/
│   │   ├── POST_checkout_direct_payment.md
│   │   └── GET_orders_id_payment_status.md
│   └── identity/
│       └── POST_verify_email_otp.md
└── .memory/
    └── direct-payment-review-summary.md ← 📋 Review doc
```

---

## ✅ Ready to Code

**All green lights**:
- ✅ Specifications approved
- ✅ 73 tasks broken down
- ✅ Timeline planned (4 weeks)
- ✅ Security reviewed
- ✅ Testing strategy defined
- ✅ Rollout plan ready

**Status**: 🚀 **READY FOR IMPLEMENTATION**

---

**Created by**: Kiro Agent  
**Date**: 2026-12-06  
**Next**: Assign developer & start T049 (migration)
