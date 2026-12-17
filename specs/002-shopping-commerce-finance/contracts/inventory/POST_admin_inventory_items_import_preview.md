# Admin xem trước (Preview) import hàng loạt kho TikTok

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/inventory-items/import/preview`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`, `BIZ-UI-03`)

## Mô tả

Kiểm tra dữ liệu bảng đã tách cột từ file `.txt` / `.xlsx` trước khi nhập kho hàng loạt: xác minh Kho thuộc Sản phẩm TikTok (chặn `buff-*`), kiểm tra lệch số cột từng dòng, tách bạch `payload` vs `publicMetadata` (`BIZ-09`, `BIZ-TIKTOK-02`), validate giá vốn `costPrice` và giá bán `price`, và trả bản xem trước tối đa 5 dòng đầu (giá trị `payload` được che).

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `productId`: UUID Kho đích (bắt buộc thuộc Sản phẩm TikTok, không thuộc `buff-*`; thay `productVariantId`).
- `rows`: mảng dòng dữ liệu (`string[][]`, tối thiểu 1 dòng, tối đa 1000 dòng/lô).
- `expectedColumnCount?`: số cột kỳ vọng (nếu không truyền lấy theo số cột dòng đầu tiên hoặc max index của mapping).
- `columnMappings`: mảng ánh xạ từng cột: `{ columnIndex: number, group: 'payload' | 'publicMetadata' | 'costPrice' | 'price' | 'ignore', fieldKey?: string }`.
- `defaultCostPrice?`: decimal string `>= 0` (áp dụng khi không map cột `costPrice` hoặc dòng trống giá vốn).
- `defaultPrice?`: decimal string `>= 0` (giá bán áp dụng khi không map cột `price` hoặc dòng trống). Dòng không có giá và không có `defaultPrice` bị đánh dấu lỗi (spec 008).

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).

## Validation

- `productId` là UUID hợp lệ và thuộc Sản phẩm TikTok (`product.slug` không bắt đầu bằng `buff-`).
- `columnMappings` phải có ít nhất 1 cột `payload`, tối đa 1 cột `costPrice`, không trùng `columnIndex`.
- Cấm đưa khóa nhạy cảm (`password`, `pass`, `passwd`, `pwd`, `emailPassword`, `cookie`, `2fa`, `totp`, `secret`, `token`, `apiKey`, `privateKey`, `payload`) vào `publicMetadata`.
- `defaultCostPrice` và cột `costPrice` (nếu có) phải là số thập phân hợp lệ `>= 0`.
- Kiểm tra lệch số cột: dòng có `row.length !== expectedColumnCount` bị đánh dấu lỗi `COLUMN_COUNT_MISMATCH`.

## Response

### Success `200`

```json
{
  "success": true,
  "data": {
    "totalRows": 2,
    "validCount": 1,
    "errorCount": 1,
    "expectedColumnCount": 4,
    "canImport": false,
    "previewRows": [
      {
        "rowIndex": 0,
        "valid": true,
        "columnCount": 4,
        "payloadKeys": ["username", "password"],
        "payloadMasked": { "username": "tik***", "password": "***" },
        "publicMetadata": { "followerCount": 12000, "videoCount": 0, "niche": "TikTok" },
        "costPrice": "25000.0000",
        "errors": []
      }
    ],
    "errorRows": [
      {
        "rowIndex": 1,
        "columnCount": 3,
        "errors": ["Số cột thực tế (3) lệch so với số cột chuẩn (4)."]
      }
    ]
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
  "message": "Không được phép đưa trường nhạy cảm vào thông tin công khai (publicMetadata).",
  "errorCode": "SENSITIVE_FIELD_IN_PUBLIC_METADATA"
}
```

### Error codes

- `VALIDATION_ERROR`
- `SENSITIVE_FIELD_IN_PUBLIC_METADATA`
- `NON_TIKTOK_PRODUCT_NOT_ALLOWED`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`

## Ràng buộc nghiệp vụ

- Chỉ đọc/validate, KHÔNG ghi DB kho hàng.
- Tách cứng `payload` và `publicMetadata` (`BIZ-09`, `BIZ-TIKTOK-02`).
- Phát hiện mọi dòng lệch số cột hoặc sai định dạng `costPrice` / `followerCount` / `videoCount` để FE tô đỏ cho sửa hoặc bỏ qua trước khi gọi import.

## Idempotency

Endpoint read/validate thuần túy, không ghi DB, retry an toàn.

## Transaction & concurrency

- Không mở transaction ghi.

## Dữ liệu nhạy cảm

- Giá trị `payload` trong `previewRows` được che (`payloadMasked`), không log `rows` gốc hoặc credentials ra log hệ thống.

## Audit

Không ghi `AdminAuditLog` cho bước xem trước (không thay đổi DB).

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
