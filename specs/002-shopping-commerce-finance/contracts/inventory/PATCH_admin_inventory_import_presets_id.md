# Admin cập nhật preset import kho TikTok

## Endpoint

- Method: `PATCH`
- URL: `/api/v1/admin/inventory/import-presets/{id}`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`)

## Mô tả

Cập nhật tên, nhãn nguồn, loại file hoặc cấu hình mapping cột của một preset đã lưu.

## Request

### Path params

- `id`: UUID của preset.

### Query params

- Không có.

### Body

- `name?`: chuỗi 2..120 ký tự.
- `sourceName?`: chuỗi <= 120 ký tự hoặc `null`.
- `fileType?`: `TXT | XLSX`.
- `config?`: object cấu hình mapping cột (theo cùng quy tắc validate như tạo mới).

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).

## Validation

- `id` phải là UUID hợp lệ.
- Nếu cập nhật `config`, áp dụng đầy đủ rule tách bạch `payload`/`publicMetadata`, tối thiểu 1 cột `payload`, tối đa 1 cột `costPrice`, `defaultCostPrice` decimal string `>= 0`.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "preset": {
      "id": "b1a2c3d4-0000-4000-8000-000000000001",
      "name": "Nguồn A - cập nhật",
      "sourceName": "Nguồn A",
      "fileType": "TXT",
      "config": {
        "delimiter": "|",
        "hasHeader": true,
        "sheetName": null,
        "defaultCostPrice": "30000.0000",
        "columnMappings": [
          { "columnIndex": 0, "group": "payload", "fieldKey": "username" },
          { "columnIndex": 1, "group": "payload", "fieldKey": "password" }
        ]
      },
      "createdByAccountId": "a1a2c3d4-0000-4000-8000-000000000001",
      "createdAt": "2026-12-15T10:00:00.000Z",
      "updatedAt": "2026-12-15T10:05:00.000Z"
    }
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
  "message": "Không tìm thấy preset.",
  "errorCode": "NOT_FOUND"
}
```

### Error codes

- `VALIDATION_ERROR`
- `SENSITIVE_FIELD_IN_PUBLIC_METADATA`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `CONFLICT`

## Ràng buộc nghiệp vụ

- Không được đổi `name` trùng preset khác (`409 CONFLICT`).
- Sửa preset không làm thay đổi các `InventoryItem` đã import trước đó.

## Idempotency

Không yêu cầu `Idempotency-Key`; cập nhật theo `id` và check trùng `name`.

## Transaction & concurrency

- Chạy trong DB transaction với lock dòng preset và ghi `AdminAuditLog` (`before`/`after`).

## Dữ liệu nhạy cảm

- Không lưu hay trả dữ liệu nhạy cảm của kho.

## Audit

Có. Ghi `AdminAuditLog` với action `INVENTORY_IMPORT_PRESET_UPDATE`, `targetType = 'InventoryImportPreset'`, `targetId = id`.

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
