# Admin nhập hàng loạt kho tài khoản TikTok

## Endpoint

- Method: `POST`
- URL: `/api/v1/admin/inventory-items/import`
- Module: `inventory`
- Auth: `Admin`
- User stories: `US-ADM-02` (`spec 002 US8`, `spec 005 US1 FR-004`, `BIZ-UI-03`)

## Mô tả

Nhập hàng loạt tài khoản TikTok vào kho từ dữ liệu đã tách cột và map nhóm (`payload`, `publicMetadata`, `costPrice`, `price`, `ignore`). Toàn bộ lô chạy trong một DB transaction, mã hóa `payload` bằng `CryptoService`, tách riêng `publicMetadata` và lưu `costPrice`.

## Request

### Path params

- Không có.

### Query params

- Không có.

### Body

- `productId`: UUID Kho thuộc Sản phẩm TikTok (thay `productVariantId`).
- `rows`: mảng dòng dữ liệu (`string[][]`, 1..1000 dòng).
- `expectedColumnCount?`: số cột kỳ vọng.
- `columnMappings`: mảng ánh xạ cột `{ columnIndex, group: 'payload' | 'publicMetadata' | 'costPrice' | 'price' | 'ignore', fieldKey? }`.
- `defaultCostPrice?`: decimal string `>= 0`.
- `defaultPrice?`: decimal string `>= 0`, giá bán áp cho dòng không có cột `price`. Dòng không có giá và không có `defaultPrice` → lỗi dòng (spec 008).
- `presetId?`: UUID preset sử dụng (optional, để tham chiếu audit).

### Headers

- `Authorization: Bearer <accessToken>` (role `ADMIN`).
- `Idempotency-Key?`: khuyến nghị truyền để chống nhập trùng lặp khi retry mạng.

## Validation

- Áp dụng toàn bộ rule validate của endpoint `/import/preview`.
- Từ chối ngay (`400 IMPORT_VALIDATION_FAILED`) nếu tồn tại bất kỳ dòng nào lệch số cột, thiếu toàn bộ giá trị `payload`, hoặc `costPrice` không hợp lệ — không lưu một phần.
- Chặn Kho nội bộ `buff-*` (`400 NON_TIKTOK_PRODUCT_NOT_ALLOWED`).

## Response

### Success `201`

```json
{
  "success": true,
  "data": {
    "importedCount": 2,
    "productId": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
    "items": [
      {
        "id": "c10167bb-2b7d-4f04-961b-c9bfc5aed272",
        "productId": "8f8f7a6e-62c7-4c2f-95bc-33d8312e7a7a",
        "price": "120000.0000",
        "status": "AVAILABLE",
        "costPrice": "25000.0000",
        "publicMetadata": { "followerCount": 12000, "videoCount": 0, "niche": "TikTok" },
        "createdAt": "2026-12-15T10:00:00.000Z"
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
  "message": "Dữ liệu import có 1 dòng lỗi (lệch số cột hoặc thiếu trường bắt buộc).",
  "errorCode": "IMPORT_VALIDATION_FAILED"
}
```

### Error codes

- `VALIDATION_ERROR`
- `IMPORT_VALIDATION_FAILED`
- `SENSITIVE_FIELD_IN_PUBLIC_METADATA`
- `NON_TIKTOK_PRODUCT_NOT_ALLOWED`
- `IDEMPOTENCY_CONFLICT`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`

## Ràng buộc nghiệp vụ

- Chỉ áp dụng cho Sản phẩm TikTok (`BIZ-UI-03`).
- `payload` luôn được mã hóa bằng `CryptoService.encryptJson()` trước khi lưu vào `encryptedPayload`; tách biệt tuyệt đối với `publicMetadata` (`BIZ-09`, `BIZ-TIKTOK-02`).
- `costPrice` chỉ trả trong API admin, không bao giờ lộ ra public hoặc partner API.
- Khi có bất kỳ lỗi nào ở một dòng trong lúc lưu, toàn bộ transaction rollback (all-or-nothing).

## Idempotency

Nếu client gửi header `Idempotency-Key`, sử dụng `IdempotencyService` trong cùng transaction với scope `admin-inventory-import`:
- Cùng key + cùng body trả lại response đã commit (không tạo thêm item kho).
- Cùng key + khác body trả `409 IDEMPOTENCY_CONFLICT`.

## Transaction & concurrency

- Toàn bộ quá trình validate Kho, insert batch `InventoryItem`, lưu `IdempotencyRecord` và ghi `AdminAuditLog` chạy trong **1 DB transaction**.

## Dữ liệu nhạy cảm

- Response KHÔNG trả `payload` plaintext hay `encryptedPayload`.
- Log hệ thống và `AdminAuditLog` KHÔNG được ghi `rows` hay bất kỳ giá trị `payload` nào.

## Audit

Có. Ghi `AdminAuditLog` với action `INVENTORY_BULK_IMPORT`, `targetType = 'Product'`, `targetId = productId`, `metadata = { importedCount, presetId, hasDefaultCostPrice }` (tuyệt đối không ghi `payload`).

## Liên kết

- Conventions: [api-conventions](../../../000-foundation/contracts/api-conventions.md)
- Entities: [entities](../../../000-foundation/contracts/entities.md)
