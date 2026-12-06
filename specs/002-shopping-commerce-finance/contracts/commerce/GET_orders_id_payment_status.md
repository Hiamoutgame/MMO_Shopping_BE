# Kiểm Tra Trạng Thái Thanh Toán (Payment Status Polling)

## Endpoint

- Method: `GET`
- URL: `/api/v1/orders/{orderId}/payment-status`
- Module: `commerce`
- Auth: `User` hoặc public (nếu có payment code)
- **Status**: 🚧 TO BE IMPLEMENTED

## Mô tả

Endpoint cho frontend polling kiểm tra trạng thái thanh toán của đơn hàng direct payment. Dùng để cập nhật UI realtime khi user chờ thanh toán.

**Use case**: 
- User scan QR → chuyển khoản → quay lại trang web
- Frontend poll endpoint này mỗi 3-5 giây
- Khi `paymentStatus = PAID`, redirect đến trang order detail

## Request

### Path params

- `orderId`: UUID của order

### Query params

- `paymentCode`: string (optional) - Cho phép check không cần auth

### Headers

- `Authorization: Bearer <accessToken>` (optional nếu có paymentCode)

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "orderId": "uuid",
    "paymentStatus": "PENDING",
    "orderStatus": "PENDING",
    "paidAt": null,
    "expiresAt": "2026-12-06T10:45:00Z",
    "remainingSeconds": 847
  },
  "message": "OK",
  "errorCode": null
}
```

**Fields**:
- `paymentStatus`: `PENDING` | `PAID` | `FAILED`
- `orderStatus`: `PENDING` | `PROCESSING` | `COMPLETED` | `CANCELLED`
- `paidAt`: ISO timestamp khi thanh toán thành công, null nếu chưa
- `expiresAt`: Thời điểm order sẽ bị hủy (15 phút từ lúc tạo)
- `remainingSeconds`: Số giây còn lại trước khi timeout

### Error codes

- `NOT_FOUND` - Order không tồn tại
- `FORBIDDEN` - Không có quyền xem order này (nếu không có paymentCode)
- `UNAUTHORIZED` - Token không hợp lệ

## Access Control

**Cho phép access nếu**:
1. User là chủ đơn hàng (via JWT token), HOẶC
2. Query param `paymentCode` khớp với order

**Lý do cho phép public access với paymentCode**:
- Guest checkout không có account
- Không cần đăng nhập để check trạng thái
- Payment code đủ làm "secret" để verify ownership

## Implementation Notes

**Caching**: 
- Cache 5 seconds để giảm DB load
- Key: `payment-status:{orderId}`

**Rate limiting**:
- Max 20 requests/minute per orderId
- Trả `429 TOO_MANY_REQUESTS` nếu vượt

**Optimization**:
- Chỉ query bảng `orders`, không cần join
- Index: `(id, payment_status, expires_at)`

## Frontend Polling Pattern

```javascript
// Polling mỗi 5 giây
const checkPaymentStatus = async (orderId) => {
  const response = await fetch(`/api/v1/orders/${orderId}/payment-status`);
  const data = await response.json();
  
  if (data.data.paymentStatus === 'PAID') {
    // Redirect to order detail
    window.location.href = `/orders/${orderId}`;
  } else if (data.data.paymentStatus === 'FAILED' || data.data.orderStatus === 'CANCELLED') {
    // Show error
    alert('Thanh toán thất bại hoặc đã hết hạn');
  } else {
    // Continue polling
    setTimeout(() => checkPaymentStatus(orderId), 5000);
  }
};
```

**Stop polling khi**:
- `paymentStatus = PAID` (thành công)
- `paymentStatus = FAILED` (thất bại)
- `orderStatus = CANCELLED` (hết hạn)
- `remainingSeconds < 0` (timeout)

## Related

- `POST /checkout/direct` - Tạo order và trả về pollUrl
- `POST /payments/sepay/webhook` - Webhook cập nhật paymentStatus

---

**Created**: 2026-12-06  
**Status**: Specification - Awaiting implementation
