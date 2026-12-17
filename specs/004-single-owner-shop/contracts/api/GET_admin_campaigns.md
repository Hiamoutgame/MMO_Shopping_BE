# Danh sách campaign cho admin

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/campaigns`
- Module: `buff-tuong-tac`
- Auth: `Admin`

## Mô tả

Trả mọi gói buff chưa xóa, gồm bản nháp, cấu hình dịch vụ nhà cung cấp và giá bán đã tính (`pricePerThousand`). API công khai `GET /api/v1/campaigns` không trả các dữ liệu này.

## Request

- Header: `Authorization: Bearer <accessToken>`.
- Không có path params, query params và body.

## Validation

Không có dữ liệu đầu vào.

## Response

### Success `200`

```json
{
  "success": true,
  "data": [
    {
      "id": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
      "seasonId": null,
      "productId": "c10167bb-2b7d-4f04-961b-c9bfc5aed272",
      "name": "Tăng view TikTok",
      "slug": "tang-view-tiktok",
      "description": null,
      "imageUrl": null,
      "buffType": "VIEW",
      "platform": "tiktok",
      "maxQuantityPerOrder": 1000,
      "externalServiceId": 42,
      "externalServiceType": "Default",
      "externalMinQuantity": 100,
      "externalMaxQuantity": 5000,
      "startTime": "2026-12-01T00:00:00.000Z",
      "endTime": "2026-12-31T00:00:00.000Z",
      "status": "DRAFT",
      "pricePerThousand": "1073",
      "createdAt": "2026-12-01T00:00:00.000Z",
      "updatedAt": "2026-12-01T00:00:00.000Z",
      "deletedAt": null
    }
  ],
  "message": "OK",
  "errorCode": null
}
```

### Error codes

- `UNAUTHORIZED`: thiếu hoặc sai access token.
- `FORBIDDEN`: account không phải admin.

## Ràng buộc nghiệp vụ

Sắp xếp theo `createdAt` giảm dần. `pricePerThousand` là VND cho 1.000 lượt dạng chuỗi số nguyên, `null` khi gói chưa có giá. Campaign đã xóa mềm không xuất hiện.

## Idempotency

Endpoint chỉ đọc nên gọi lại an toàn.

## Transaction & concurrency

Không mở transaction.

## Dữ liệu nhạy cảm

`externalServiceId` và giới hạn của nhà cung cấp chỉ dành cho admin. Không trả khóa API của nhà cung cấp.

## Audit

Không ghi audit vì endpoint chỉ đọc.
