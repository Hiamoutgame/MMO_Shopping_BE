# Admin tạo preset import kho TikTok

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/inventory/import-presets`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`)

## Mô tả

Lưu mới một cấu hình mapping cột nguồn hàng `.txt` / `.xlsx` để tái sử dụng ở các lần nhập kho TikTok sau.

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `name`: chuỗi 2..120 ký tự, duy nhất (`UNIQUE`).
- `sourceName?`: chuỗi <= 120 ký tự (nhãn nguồn hàng, optional).
- `fileType`: `TXT | XLSX`.
- `config`: object gồm:
  - `delimiter?`: chuỗi delimiter cho `TXT` (`|`, `:`, `;`, `,`, `\t`, hoặc chuỗi tự nhập 1..10 ký tự).
  - `hasHeader`: boolean (`true` nếu dòng đầu là tiêu đề/ghi chú).
  - `sheetName?`: tên sheet mặc định cho `XLSX`.
  - `defaultCostPrice?`: decimal string `>= 0` (giá vốn chung mặc định).
  - `columnMappings`: mảng `{ columnIndex: number (>=0), group: 'payload' | 'publicMetadata' | 'costPrice' | 'ignore', fieldKey?: string }`.

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).

## Validation

- `name` không rỗng, dài 2..120 ký tự.
- `columnMappings` phải có ít nhất 1 cột thuộc nhóm `payload`, tối đa 1 cột thuộc nhóm `costPrice`, không trùng `columnIndex`.
- Cấm đưa tên khóa nhạy cảm (`password`, `pass`, `passwd`, `pwd`, `emailPassword`, `cookie`, `2fa`, `totp`, `secret`, `token`, `apiKey`, `privateKey`, `payload`) vào nhóm `publicMetadata` (`BIZ-09`, `BIZ-TIKTOK-02`).
- `defaultCostPrice` nếu có phải là decimal string không âm (tối đa 4 chữ số thập phân).

## Response

### Success `201`

```json
{
  "success": true,
  "data": {
    "preset": {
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
          { "columnIndex": 1, "group": "payload", "fieldKey": "password" }
        ]
      },
      "createdByAccountId": "a1a2c3d4-0000-4000-8000-000000000001",
      "createdAt": "2026-12-15T10:00:00.000Z",
      "updatedAt": "2026-12-15T10:00:00.000Z"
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
  "message": "Tên preset đã tồn tại.",
  "errorCode": "CONFLICT"
}
```

### Error codes

- `VALIDATION_ERROR`
- `SENSITIVE_FIELD_IN_PUBLIC_METADATA`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `CONFLICT`

## Ràng buộc nghiệp vụ

- Tên preset là duy nhất; trùng tên trả `409 CONFLICT`.
- Phân tách cứng nhóm `payload` (sẽ mã hóa khi import) và `publicMetadata` (công khai cho khách) ngay từ lúc cấu hình preset (`BIZ-09`, `BIZ-TIKTOK-02`).

## Idempotency

Không yêu cầu `Idempotency-Key`; kiểm tra trùng tên qua ràng buộc `UNIQUE(name)`.

## Transaction & concurrency

- Tạo preset và ghi `AdminAuditLog` chạy trong một DB transaction; trùng `name` do cạnh tranh trả `409 CONFLICT`.

## Dữ liệu nhạy cảm

- Preset chỉ lưu schema mapping cột, không chứa dữ liệu tài khoản hay secret.

## Audit

Có. Ghi `AdminAuditLog` với action `INVENTORY_IMPORT_PRESET_CREATE`, `targetType = 'InventoryImportPreset'`, `targetId = preset.id`.

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
