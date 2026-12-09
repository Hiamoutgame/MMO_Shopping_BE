# POST /api/v1/partner/orders

Trạng thái dự thảo. Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/partner/orders`

## Mô tả

Mua một inventory item bằng ví của account.

## Request

`X-API-Key`, scope `orders:write`, header `Idempotency-Key` dài 1 đến 100 ký tự. JSON `{ inventoryItemId, externalOrderRef, maxUnitPrice }`.

## Validation

Inventory UUID, mã tham chiếu 1 đến 100 ký tự, tiền decimal string dương thuộc `numeric(19,4)`. Mã đối tác là mã giao dịch nội bộ, không chứa PII.

## Response

`201` với `{ orderId, orderNumber, externalOrderRef, inventoryItemId, chargedAmount, currency, paidAt }`. Replay thành công trả cùng status/body. `400 INSUFFICIENT_BALANCE` khi thiếu ví. `409 INVENTORY_NOT_AVAILABLE`, `PRICE_CHANGED`, `EXTERNAL_ORDER_REF_CONFLICT` hoặc `IDEMPOTENCY_CONFLICT` theo nguyên nhân. Thiếu header trả `400 IDEMPOTENCY_KEY_REQUIRED`.

## Ràng buộc nghiệp vụ

Account và key lấy từ guard. Backend chốt giá từ variant, kiểm giá không vượt `maxUnitPrice`, ghi snapshot và mua đúng inventory đã chọn. Một đơn là một tài khoản. Mã đối tác unique theo account.

## Idempotency

Scope `partner-checkout` theo account, không phụ thuộc key ID. Cùng body chuẩn hóa và key chống lặp trả cùng đơn sau commit. Thay body trả `409`. Dùng key chống lặp mới với mã đối tác đã dùng trả `409`; có thể tra đơn theo mã đó trong report.

## Transaction & concurrency

Claim idempotency atomic, xác thực lại quyền trong transaction và khóa giá/kho/ví. Order, ledger, SOLD và metadata replay cùng commit. Rollback khi thất bại.

## Dữ liệu nhạy cảm

Response và bản ghi replay chỉ có metadata. Bàn giao dùng endpoint riêng.

## Audit

Ghi đơn, key nguồn và ledger. Log chỉ gồm ID, kết quả và request ID.
