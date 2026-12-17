# POST /v1/reviews

Tạo review cho InventoryItem đã mua.

**Auth**: Required (USER hoặc ADMIN)

**Mục đích**: Cho phép khách đánh giá chất lượng account đã mua để người khác tham khảo.

## Request

**Method**: `POST`

**Path**: `/api/v1/reviews`

**Headers**:
- `Authorization: Bearer <access_token>`
- `Content-Type: application/json`

**Body**:
```json
{
  "orderItemId": "uuid",
  "rating": 5,
  "comment": "Account chất lượng, follower real, đúng như mô tả"
}
```

**Validation**:
- `orderItemId`: required, UUID
- `rating`: required, integer 1-5
- `comment`: optional, string, max 1000 ký tự

## Validation

**Ownership**: OrderItem phải thuộc account đăng nhập (lấy từ JWT).

**Order status**: Order tương ứng phải có `status = COMPLETED`.

**Uniqueness**: OrderItem chưa được review (kiểm tra UNIQUE constraint).

**Inventory exists**: InventoryItem tương ứng với OrderItem phải tồn tại.

## Response

### 201 CREATED

```json
{
  "success": true,
  "data": {
    "review": {
      "id": "uuid",
      "orderItemId": "uuid",
      "inventoryItemId": "uuid",
      "accountId": "uuid",
      "rating": 5,
      "comment": "Account chất lượng...",
      "createdAt": "2026-12-05T14:20:00Z"
    }
  },
  "message": "Review created successfully",
  "errorCode": null
}
```

### 404 NOT_FOUND

```json
{
  "success": false,
  "data": null,
  "message": "Order item not found or does not belong to you",
  "errorCode": "ORDER_ITEM_NOT_FOUND"
}
```

### 400 BAD_REQUEST - Order chưa completed

```json
{
  "success": false,
  "data": null,
  "message": "Cannot review order that is not completed",
  "errorCode": "ORDER_NOT_COMPLETED"
}
```

### 409 CONFLICT - Đã review

```json
{
  "success": false,
  "data": null,
  "message": "You have already reviewed this order item",
  "errorCode": "REVIEW_ALREADY_EXISTS"
}
```

## Ràng buộc nghiệp vụ

**BIZ-REVIEW-01**: User chỉ review account ĐÃ MUA (phải có OrderItem thuộc họ).

**BIZ-REVIEW-02**: Mỗi OrderItem chỉ được review 1 lần (UNIQUE constraint `order_item_id`).

**BIZ-REVIEW-03**: Review gắn với InventoryItem cụ thể, không phải Product chung.

**BIZ-REVIEW-04**: Sau khi tạo review, cần invalidate cache rating aggregate của InventoryItem tương ứng.

**BIZ-REVIEW-05**: Rate limit 10 reviews/day/user để chống spam.

## Idempotency

Không yêu cầu `Idempotency-Key` vì UNIQUE constraint đã đảm bảo không tạo trùng.
Client retry sẽ nhận 409 nếu đã review.

## Transaction & concurrency

Insert `ProductReview` trong transaction; nếu violate UNIQUE constraint thì rollback và trả 409.

## Dữ liệu nhạy cảm

Không có dữ liệu nhạy cảm trong review; comment là public.

## Audit

Không yêu cầu AdminAuditLog vì đây là action của USER, không phải admin operation.
