# Hợp đồng API bán lại

Trạng thái dự thảo. API dùng [envelope và kiểu dữ liệu của dự án](../../../docs/api/conventions.md). Tham chiếu [đặc tả](../spec.md) và [nguồn số liệu](../data-model.md).

| Endpoint | Xác thực |
| --- | --- |
| [`POST /api/v1/me/api-keys`](POST_me_api_keys.md) | JWT USER |
| [`GET /api/v1/me/api-keys`](GET_me_api_keys.md) | JWT USER |
| [`DELETE /api/v1/me/api-keys/{id}`](DELETE_me_api_keys_id.md) | JWT USER |
| [`GET /api/v1/partner/inventory-items`](GET_partner_inventory_items.md) | API key · `catalog:read` |
| [`POST /api/v1/partner/orders`](POST_partner_orders.md) | API key · `orders:write` |
| [`GET /api/v1/partner/orders/{id}`](GET_partner_orders_id.md) | API key · `orders:read` |
| [`GET /api/v1/partner/orders/{id}/delivery`](GET_partner_orders_id_delivery.md) | API key · `orders:delivery` |
| [`PUT /api/v1/partner/orders/{id}/retail-sale`](PUT_partner_orders_id_retail_sale.md) | API key · `sales:write` |
| [`GET /api/v1/me/partner/report`](GET_me_partner_report.md) | JWT USER |
| [`GET /api/v1/partner/report`](GET_partner_report.md) | API key · `reports:read` |
| [`GET /api/v1/admin/partners/report`](GET_admin_partners_report.md) | JWT ADMIN |

## Xác thực và lỗi chung

- Scope cho phép là `catalog:read`, `orders:write`, `orders:read`, `orders:delivery`, `sales:write`, `reports:read`. Từng endpoint kiểm scope độc lập. Key quyền đọc/giao hàng của một account có thể truy cập đơn API lịch sử thuộc account đó. Các ứng dụng cần dữ liệu độc lập dùng account riêng.
- Thiếu/không hợp lệ/đã thu hồi key hoặc account sở hữu bị khóa trả `401 UNAUTHORIZED`. Key hợp lệ và thiếu scope trả `403 FORBIDDEN`. JWT dùng lỗi phiên và role theo quy ước chung. Vượt rate limit trả `429 RATE_LIMITED` với `Retry-After`. Input sai định dạng trả `400 VALIDATION_ERROR`.
- List phân trang mặc định `page=1`, `pageSize=20`, tối đa 100. Items có thứ tự ổn định với ID làm khóa phụ.
- Key phải được gửi từ backend đối tác qua HTTPS. Cấp key qua dashboard dùng JWT. API key nằm trong header `X-API-Key`.

## Báo cáo USER

Query `from` và `to` là ISO 8601 có offset, cần cả hai, `from < to`, tối đa 366 ngày. Tùy chọn `keyId`, `externalOrderRef`, `page` và `pageSize`. Tra mã đơn vẫn áp khoảng ngày và owner. `data` chứa `items, total, page, pageSize, totalPages, from, to, currency, summary`. Tính `summary` trên toàn bộ tập lọc trước phân trang và sắp xếp items theo `paidAt DESC, orderId DESC`.

- `summary` có `deliveredCount, soldCount, syncedCount, wholesaleGross, wholesaleRefunded, wholesaleNet, retailNet, grossMargin`. Khi chưa có bản ghi bán lẻ, `soldCount, retailNet, grossMargin` là `null`; trường hợp đã đồng bộ nhưng chưa bán thì `soldCount=0`. Khi có dữ liệu một phần, `syncedCount` và `deliveredCount` cho biết độ phủ. Khi ledger có chênh lệch, kèm `reconciliationMismatchCount`.
- Mỗi row có `orderId, orderNumber, externalOrderRef, apiKeyId, productName, variantName, status, paidAt, deliveredAt, wholesaleGross, wholesaleRefunded, wholesaleNet, reconciliationStatus, retailSale`. `retailSale` là `null` hoặc snapshot gồm `revision, retailStatus, retailReceived, retailRefunded, updatedAt`.

## Báo cáo ADMIN

Query có cùng quy tắc khoảng ngày và phân trang. `view=accounts|keys|orders|deposits`, mặc định `accounts`. Có thể lọc `accountId` ở mọi view. `keyId` dùng ở `keys` và `orders` khi có `accountId` khớp. `view=deposits` yêu cầu `accountId`.

`data` dùng cùng envelope phân trang và thời gian. `summary` có `deliveredCount, wholesaleGross, wholesaleRefunded, wholesaleNet, reconciliationMismatchCount, confirmedDepositTotal`. Tổng tiền nạp chỉ tính khi chọn account và không đổi theo key. Khi lọc danh sách tiền nạp, chỉ trả giao dịch đã xác nhận và có ledger, còn chi tiết giao dịch chờ tra qua màn hình Finance hiện có.

| View | Trường chính trong items |
| --- | --- |
| `accounts` | `accountId, email, activeKeyCount, deliveredCount, wholesaleGross, wholesaleRefunded, wholesaleNet, confirmedDepositTotal`. Một dòng cho mỗi account từng tạo key. Sắp xếp theo `deliveredCount DESC, accountId ASC`. |
| `keys` | `accountId, apiKeyId, name, prefix, status, createdAt, lastUsedAt, deliveredCount, wholesaleGross, wholesaleRefunded, wholesaleNet`, sắp xếp theo `createdAt DESC, apiKeyId DESC`. |
| `orders` | `orderId, orderNumber, accountId, apiKeyId, inventoryItemId, productName, variantName, status, paidAt, deliveredAt, wholesaleGross, wholesaleRefunded, wholesaleNet, reconciliationStatus, orderLedger`. `orderLedger` có ID, loại, số tiền và mốc ghi sổ của các debit/refund liên quan. Sắp xếp theo `paidAt DESC, orderId DESC`. |
| `deposits` | `paymentTransactionId, walletTransactionId, referenceCode, status, amount, completedAt`, sắp xếp theo `completedAt DESC, paymentTransactionId DESC`. |

`reconciliationStatus` là `MATCHED` hoặc `NEEDS_REVIEW`. Thiếu ledger hoặc lệch với snapshot cần hiển thị để đối soát. Các tổng theo order vẫn dùng ledger.
