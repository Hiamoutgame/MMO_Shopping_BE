# Admin xóa preset import kho TikTok

## Endpoint

- Method: `DELETE`
- URL: `/api/v1/admin/inventory/import-presets/{id}`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`)

## Mô tả

Xóa một preset cấu hình import kho TikTok khỏi hệ thống.

## Request

### Path params

- `id`: UUID của preset.

### Query params

- Không có.

### Body

- Không có.

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).

## Validation

- `id` phải là UUID hợp lệ.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "deleted": true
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
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`

## Ràng buộc nghiệp vụ

- Xóa preset không ảnh hưởng tới các `InventoryItem` đã nhập trước đó.

## Idempotency

Xóa theo `id`; gọi lại khi đã xóa trả `404 NOT_FOUND`.

## Transaction & concurrency

- Xóa và ghi `AdminAuditLog` trong cùng DB transaction.

## Dữ liệu nhạy cảm

- Không trả hay lưu secret.

## Audit

Có. Ghi `AdminAuditLog` với action `INVENTORY_IMPORT_PRESET_DELETE`, `targetType = 'InventoryImportPreset'`, `targetId = id`.

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
