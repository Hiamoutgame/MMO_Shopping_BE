# Cấu hình giá bán Buff tương tác

## Endpoint

- `GET /api/v1/admin/campaigns/pricing-settings`: xem tỷ giá và % hoa hồng.
- `PATCH /api/v1/admin/campaigns/pricing-settings`: lưu và tính lại giá mọi gói.
- Module: `buff-tuong-tac`
- Auth: `Admin`

## Mô tả

Giá bán cho 1.000 lượt = làm tròn lên( `rate` USD của nhà cung cấp × `usdToVnd` × (100 + `commissionPercent`) / 100 ), tối thiểu 1 ₫. Xem [nghiệp vụ mục 8](../business/buff-tuong-tac.md).

## Request

### `GET`

Không có tham số.

### `PATCH`

```json
{ "usdToVnd": 26000, "commissionPercent": 50 }
```

## Validation

| Trường | Quy tắc |
| --- | --- |
| `usdToVnd` | Bắt buộc, số nguyên 1.000–1.000.000 |
| `commissionPercent` | Bắt buộc, số 0–1.000, tối đa 2 chữ số thập phân |

Trường thừa bị từ chối (`400`).

## Response

### `GET` `200`

```json
{ "success": true, "data": { "usdToVnd": 26000, "commissionPercent": 50 }, "message": "OK", "errorCode": null }
```

Chưa lưu lần nào thì trả giá trị mặc định 26.000 và 50.

### `PATCH` `200`

```json
{
  "success": true,
  "data": {
    "settings": { "usdToVnd": 26000, "commissionPercent": 50 },
    "updated": 3,
    "unavailable": ["Tăng like Facebook"]
  },
  "message": "OK",
  "errorCode": null
}
```

`updated` là số gói đã tính lại giá. `unavailable` là tên các gói mà dịch vụ nhà cung cấp không còn bán hoặc không có giá; các gói này giữ giá cũ.

### Error codes

- `VALIDATION_ERROR` (`400`): sai kiểu hoặc ngoài khoảng.
- `UNAUTHORIZED`, `FORBIDDEN`.
- `503`: không gọi được nhà cung cấp. Cấu hình đã lưu nhưng giá chưa tính lại; cron đầu giờ sẽ thử lại.

## Ràng buộc nghiệp vụ

- Lưu ở `system_settings`, khóa `settings.buff_pricing`. Không đổi cấu trúc DB.
- Giá ghi vào `basePrice` (= giá / 1.000) của sản phẩm ẩn `buff-<slug>` của từng gói.
- Cron đầu mỗi giờ (`refreshPrices`) tính lại giá theo `rate` mới nhất.
- Yêu cầu buff đã tạo giữ `unitPrice` đã chụp, không đổi theo.

## Idempotency

Gửi lại cùng giá trị cho cùng kết quả. Tính lại giá là thao tác ghi đè, an toàn khi chạy lặp.

## Transaction & concurrency

Mỗi gói lưu trong một transaction riêng. Lưu cấu hình và cron chạy cùng lúc thì lần ghi sau thắng; cả hai đọc cấu hình mới nhất.

## Dữ liệu nhạy cảm

Hoa hồng và tỷ giá chỉ dành cho admin. API công khai chỉ trả `pricePerThousand`.

## Audit

Chưa ghi audit log cho thao tác này.
