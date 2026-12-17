# Admin liệt kê preset import kho TikTok

## Endpoint

- Method: `GET`
- URL: `/api/v1/admin/inventory/import-presets`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`)

## Mô tả

Liệt kê danh sách mẫu cấu hình (Preset) mapping cột khi import tài khoản TikTok từ file `.txt` / `.xlsx` theo từng nguồn hàng.

## Request

### Path params

- Không có.

### Query params

- `page?`: số nguyên >= 1 (mặc định `1`).
- `pageSize?`: số nguyên 1..100 (mặc định `20`).
- `fileType?`: `TXT | XLSX`.
- `search?`: tìm theo `name` hoặc `sourceName`.

### Body

- Không có.

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).

## Validation

- `page >= 1`, `pageSize` trong `[1, 100]`.
- `fileType` nếu truyền phải thuộc `TXT | XLSX`.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "b1a2c3d4-0000-4000-8000-000000000001",
        "name": "Nguồn A - user|pass|mail|2fa",
        "sourceName": "Nguồn A",
        "fileType": "TXT",
        "config": {
          "delimiter": "|",
          "hasHeader": false,
          "sheetName": null,
          "defaultCostPrice": "25000.0000",
          "columnMappings": [
            { "columnIndex": 0, "group": "payload", "fieldKey": "username" },
            { "columnIndex": 1, "group": "payload", "fieldKey": "password" },
            { "columnIndex": 2, "group": "payload", "fieldKey": "email" },
            { "columnIndex": 3, "group": "payload", "fieldKey": "2fa" }
          ]
        },
        "createdByAccountId": "a1a2c3d4-0000-4000-8000-000000000001",
        "createdAt": "2026-12-15T10:00:00.000Z",
        "updatedAt": "2026-12-15T10:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20,
    "totalPages": 1
  },
  "message": "OK",
  "errorCode": null
}
```

### Error example

```json
{
  "success": false,
  "data": null,
  "message": "Không có quyền truy cập.",
  "errorCode": "FORBIDDEN"
}
```

### Error codes

- `VALIDATION_ERROR`
- `UNAUTHORIZED`
- `FORBIDDEN`

## Ràng buộc nghiệp vụ

- Chỉ `ADMIN` được xem danh sách preset (`BIZ-05`, `BIZ-20`).
- Danh sách phân trang theo envelope chuẩn `{ items, total, page, pageSize, totalPages }`.
- Cấu hình mapping trong preset chỉ lưu tên cột và nhóm ánh xạ, không lưu dữ liệu tài khoản.

## Idempotency

GET endpoint là read-only và có thể retry an toàn.

## Transaction & concurrency

- Read endpoint không mở transaction ghi.

## Dữ liệu nhạy cảm

- Không chứa `encryptedPayload`, thông tin đăng nhập kho hay secret.

## Audit

Không bắt buộc cho thao tác đọc danh sách preset.

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
