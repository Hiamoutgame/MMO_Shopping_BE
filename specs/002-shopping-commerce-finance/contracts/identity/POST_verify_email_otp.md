# Xác Thực Email cho Guest Checkout

## Endpoint

- Method: `POST`
- URL: `/api/v1/verify-email-otp`
- Module: `identity`
- Auth: None (public endpoint)
- **Status**: 🚧 TO BE IMPLEMENTED

## Mô tả

Xác thực email bằng OTP (One-Time Password) cho guest checkout hoặc user chưa verify email. OTP gửi qua email, hết hạn sau 10 phút.

**Flow**:
1. User nhập email trong form checkout
2. Backend gửi OTP về email (khi detect email chưa verify)
3. User nhập OTP code trong form
4. POST endpoint này để verify
5. Retry checkout với cùng `Idempotency-Key`

## Request

### Body

```json
{
  "email": "user@example.com",
  "otpCode": "123456"
}
```

**Validation**:
- `email`: Email hợp lệ, max 255 chars
- `otpCode`: 6 chữ số

### Headers

Không cần `Authorization` (public endpoint)

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "verified": true,
    "email": "user@example.com",
    "verificationToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expiresIn": 3600
  },
  "message": "Email đã được xác thực.",
  "errorCode": null
}
```

**verificationToken**: 
- Short-lived JWT (1 hour)
- Dùng để checkout ngay không cần đăng nhập
- Payload: `{ email, verified: true, exp }`

### Error Codes

- `VALIDATION_ERROR` - Email hoặc OTP không hợp lệ
- `OTP_INVALID` - OTP sai
- `OTP_EXPIRED` - OTP đã hết hạn (> 10 phút)
- `TOO_MANY_ATTEMPTS` - Nhập sai OTP quá 5 lần

## Business Rules

### BR-EV-01: OTP Generation

**When**: User checkout với email chưa verify  
**Then**:
1. Generate random 6-digit OTP
2. Store trong Redis: `otp:{email}` = `{code, attempts: 0, createdAt}`
3. TTL = 10 minutes
4. Gửi email với subject "Xác thực email - Mã OTP: {code}"

### BR-EV-02: OTP Validation

**Check**:
1. OTP tồn tại trong Redis
2. Chưa hết hạn (< 10 phút)
3. Code khớp
4. Attempts < 5

**On success**:
1. Delete OTP khỏi Redis
2. Mark email verified trong session/token
3. Return verificationToken

**On failure**:
1. Increment attempts
2. If attempts >= 5: Delete OTP, trả `TOO_MANY_ATTEMPTS`

### BR-EV-03: Rate Limiting

**Send OTP**: Max 3 lần / 1 hour per email  
**Verify OTP**: Max 10 lần / 10 minutes per IP

## Email Template

**Subject**: `[MMO Shop] Xác thực email - Mã OTP: {code}`

**Body**:
```html
<h2>Xác Thực Email</h2>
<p>Bạn đang thực hiện thanh toán tại MMO Shop.</p>
<p>Mã xác thực của bạn là:</p>
<h1 style="color: #4F46E5; font-size: 32px; letter-spacing: 8px;">{code}</h1>
<p>Mã có hiệu lực trong <strong>10 phút</strong>.</p>
<p>Nếu bạn không thực hiện hành động này, vui lòng bỏ qua email này.</p>
```

## Integration với Checkout

**CheckoutDirectDto** cần thêm field:
```typescript
{
  email?: string;
  verificationToken?: string; // JWT từ verify-email-otp
}
```

**CheckoutDirect logic**:
```typescript
if (dto.email && !user) {
  // Guest checkout
  if (!dto.verificationToken) {
    // Gửi OTP
    await emailService.sendOTP(dto.email);
    throw new EmailVerificationRequiredException();
  }
  
  // Verify token
  const verified = jwtService.verify(dto.verificationToken);
  if (verified.email !== dto.email) {
    throw new UnauthorizedException();
  }
  
  // Proceed với guest checkout
}
```

## Redis Data Structure

```
Key: otp:{email}
Value: {
  "code": "123456",
  "attempts": 0,
  "createdAt": "2026-12-06T10:30:00Z"
}
TTL: 600 seconds (10 minutes)

Key: otp_rate_limit:{email}
Value: count
TTL: 3600 seconds (1 hour)
```

## Security Considerations

1. **Brute Force Protection**: 
   - Max 5 attempts per OTP
   - Lock IP sau 10 failed attempts / 10 minutes

2. **Timing Attack Prevention**:
   - Constant-time comparison cho OTP

3. **Email Enumeration Prevention**:
   - Luôn trả "OTP sent" dù email có tồn tại hay không
   - Nhưng chỉ gửi email nếu thực sự hợp lệ

4. **Token Security**:
   - verificationToken short-lived (1 hour)
   - Chỉ dùng được 1 lần (store trong idempotency)

## Implementation Checklist

- [ ] Service: `EmailVerificationService.sendOTP(email)`
- [ ] Service: `EmailVerificationService.verifyOTP(email, code)`
- [ ] Controller: `POST /verify-email-otp`
- [ ] DTO: `VerifyEmailOtpDto`
- [ ] Email template: OTP verification
- [ ] Redis: OTP storage + rate limiting
- [ ] Integration: CheckoutDirect flow
- [ ] Test: Brute force protection
- [ ] Test: OTP expiration
- [ ] Test: Rate limiting

## Related Endpoints

- `POST /checkout/direct` - Trigger OTP send nếu email chưa verify
- `POST /resend-otp` - Gửi lại OTP (TO BE IMPLEMENTED)

---

**Created**: 2026-12-06  
**Status**: Specification - Awaiting implementation
