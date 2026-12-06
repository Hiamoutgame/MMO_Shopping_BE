# 📋 Tài Liệu Direct Payment - Sẵn Sàng Review

**Last Updated**: 2026-12-06  
**Branch**: `feature/direct-payment`  
**Status**: Phase 12.2 Complete ✅

---

## 📊 Progress Summary

### Overall Progress
- **Phase 12.1** (Database): 4/5 tasks (80%) ✅
- **Phase 12.2** (Core Checkout): 6/6 tasks (100%) ✅✅
- **Phase 12 Total**: 10/73 tasks (14%)

### Current Milestone
✅ **Phase 12.2 Complete** - Direct checkout với SePay integration hoàn chỉnh

---

## ✅ Phase 12.2: Core Checkout Direct (COMPLETE)

### Completed Tasks

#### T054: CheckoutDirectDto ✅
**File**: `src/modules/commerce/dto/checkout.dto.ts`

```typescript
export class CheckoutDirectDto {
  @IsOptional()
  @IsUUID()
  cartId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  voucherCode?: string;

  @IsEmail()
  email: string;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  verificationToken?: string;
}
```

**Validation**:
- Email required + format validation
- PaymentMethod enum (WALLET | SEPAY_DIRECT)
- Optional verificationToken cho guest checkout
- CartId + voucherCode optional

---

#### T055: CommerceService.checkoutDirect() ✅
**File**: `src/modules/commerce/services/commerce.service.ts`

**Core Logic**:
```typescript
async checkoutDirect(
  accountId: string | null,
  dto: CheckoutDirectDto,
  idempotencyKey?: string,
) {
  // 1. Validate idempotency key (required)
  // 2. Validate payment method = SEPAY_DIRECT
  // 3. Validate guest email verification
  // 4. Transaction:
  //    - Get cart + items
  //    - Validate products ACTIVE
  //    - Calculate prices + apply voucher
  //    - Generate payment code
  //    - Create order (PENDING, 15min timeout)
  //    - Reserve inventory for 15 minutes
  //    - Create voucher redemption
  //    - Return payment instructions
}
```

**Key Features**:
- 15-minute inventory reserve với `expiresAt`
- Payment code from `SepayClientService`
- Guest checkout support (email = accountId)
- Idempotency replay support

---

#### T056: Controller POST /checkout/direct ✅
**File**: `src/modules/commerce/controllers/commerce.controller.ts`

```typescript
@Post('checkout/direct')
@UseGuards(OptionalJwtAuthGuard)
async checkoutDirect(
  @CurrentUser() user: User | undefined,
  @Body() dto: CheckoutDirectDto,
  @Headers('idempotency-key') idempotencyKey?: string,
) {
  return this.commerceService.checkoutDirect(
    user?.accountId || null,
    dto,
    idempotencyKey,
  );
}
```

**Features**:
- Optional JWT auth (support both logged-in + guest)
- Idempotency-Key header required
- Returns payment instructions immediately

---

#### T057: SePay Integration ✅
**Changes**:
- Inject `SepayClientService` vào `CommerceService`
- Delegate `generatePaymentCode()` cho SePay service
- Remove custom `randomBytes` implementation

**Code**:
```typescript
constructor(
  // ... existing deps
  private readonly sepayClientService: SepayClientService,
) {}

private generatePaymentCode(): string {
  return this.sepayClientService.generatePaymentCode();
}
```

---

#### T058: Response Formatting ✅
**Output Structure**:
```typescript
{
  success: true,
  data: {
    orderId: string,
    orderNumber: string,
    totalAmount: string,
    currency: 'VND',
    paymentCode: string,
    expiresAt: string (ISO),
    qrUrl: string,         // QR code image URL
    pollUrl: string,        // GET /api/v1/orders/{id}/payment-status
    bankAccount: {
      bankCode: string,     // e.g. "970422"
      accountNumber: string,
      accountHolder: string,
      transferContent: string  // payment code
    }
  }
}
```

**SePay Instructions**:
```typescript
const paymentInstructions = this.sepayClientService.buildInstructions(
  paymentCode,
  totalAmount,
);
```

Returns:
- QR image URL (VietQR format)
- Bank transfer details (MBBank)
- Transfer content = payment code
- Poll URL for payment status

---

#### T059: Unit Tests ✅
**File**: `src/modules/commerce/services/commerce.service.spec.ts`

**Test Coverage**:
```typescript
describe('checkoutDirect', () => {
  it('should validate required fields', async () => {
    // Email, paymentMethod required
  });

  it('should enforce idempotency key', async () => {
    // Missing key → 400 error
  });

  it('should validate payment method', async () => {
    // Only SEPAY_DIRECT allowed
  });

  it('should require email verification for guests', async () => {
    // No accountId + no verificationToken → error
  });

  it('should reserve inventory with 15min timeout', async () => {
    // expiresAt = now + 15min
    // inventory.reservedUntil = now + 15min
  });

  it('should generate crypto-secure payment code', async () => {
    // Via sepayClientService.generatePaymentCode()
  });
});
```

---

## 🎯 Key Design Decisions

### 1. Guest Checkout Flow
```
User → Provide email
     → Verify email OTP (Phase 12.5)
     → Get verificationToken
     → POST /checkout/direct với token
     → Receive payment instructions
```

### 2. 15-Minute Timeout
- Order created với `status = PENDING`
- Inventory reserved với `reservedUntil = now + 15min`
- Worker sẽ auto-cancel order sau timeout (Phase 12.3)

### 3. Payment Code
- Generated by `SepayClientService`
- Crypto-secure (randomBytes)
- Unique per order
- Used as bank transfer content

### 4. Response Format
Client receives:
- QR code URL (immediate display)
- Bank account details (manual transfer)
- Poll URL (payment status checking)
- Expiry countdown (15 minutes)

---

## 📁 Files Modified

### New Files (3)
1. `src/modules/commerce/dto/checkout.dto.ts` - CheckoutDirectDto
2. `src/modules/commerce/services/commerce.service.spec.ts` - Unit tests
3. `.memory/direct-payment-review-summary.md` - This document

### Modified Files (3)
1. `src/modules/commerce/services/commerce.service.ts`
   - Added `checkoutDirect()` method
   - Inject SepayClientService
   - SePay integration

2. `src/modules/commerce/controllers/commerce.controller.ts`
   - Added `POST /checkout/direct` endpoint
   - OptionalJwtAuthGuard

3. `src/modules/inventory/services/inventory.service.ts`
   - Added optional `expiresAt` param to `reserveForOrderItem()`

4. `specs/002-shopping-commerce-finance/tasks.md`
   - Marked T054-T059 complete ✅

---

## 🔄 Git Status

```bash
Branch: feature/direct-payment
Commits: 4
  1. feat(direct-payment): add database support (Phase 12.1)
  2. feat(direct-payment): implement core checkout logic (T054-T056)
  3. test(direct-payment): add unit tests for checkoutDirect (T059)
  4. feat(direct-payment): complete Phase 12.2 - SePay integration (T057-T058)

Files changed: 6
  - 3 new
  - 3 modified

Status: Clean, ready for Phase 12.3
```

---

## 🚀 Next Steps: Phase 12.3

### Payment Timeout Worker
- **T060**: Create `PaymentTimeoutWorker` với `@Cron('*/1 * * * *')`
- **T061**: Query expired orders
- **T062**: Release reserved inventory
- **T063**: Cancel orders + audit log
- **T064**: Integration tests

**Goal**: Auto-cancel orders sau 15 phút nếu chưa thanh toán

---

## 🎨 API Example

### Request
```http
POST /api/v1/checkout/direct
Content-Type: application/json
Idempotency-Key: uuid-here

{
  "email": "buyer@example.com",
  "paymentMethod": "SEPAY_DIRECT",
  "verificationToken": "token-from-otp-verification",
  "cartId": "uuid",
  "voucherCode": "SAVE10"
}
```

### Response (Success)
```json
{
  "success": true,
  "data": {
    "orderId": "uuid",
    "orderNumber": "ORD-20261206-ABC123",
    "totalAmount": "500000.0000",
    "currency": "VND",
    "paymentCode": "PAY123ABC456",
    "expiresAt": "2026-12-06T10:15:00.000Z",
    "qrUrl": "https://api.sepay.vn/qr?amount=500000&content=PAY123ABC456",
    "pollUrl": "/api/v1/orders/uuid/payment-status",
    "bankAccount": {
      "bankCode": "970422",
      "accountNumber": "1234567890",
      "accountHolder": "CONG TY MMO SHOP",
      "transferContent": "PAY123ABC456"
    }
  }
}
```

---

## ✅ Phase 12.2 Review Checklist

- [x] DTO validation complete
- [x] Service logic implemented
- [x] Controller endpoint created
- [x] SePay integration done
- [x] Response formatting complete
- [x] Unit tests written
- [x] Tasks.md updated
- [x] Git commits clean
- [x] Documentation complete

**Status**: ✅ READY FOR REVIEW

---

## 📝 Notes for Reviewer

1. **SePay Mock**: Current `SepayClientService.generatePaymentCode()` returns mock format. Prod sẽ call real SePay API.

2. **Email Verification**: Phase 12.5 sẽ implement OTP verification. Hiện tại assume `verificationToken` valid nếu có.

3. **Worker Dependencies**: Phase 12.3 cần để auto-cancel expired orders.

4. **Testing**: Unit tests cover validation logic. Integration tests ở Phase 12.10.

5. **Migration**: Chưa chạy migration (T053). Cần review schema trước khi apply.

---

**End of Phase 12.2 Summary**
