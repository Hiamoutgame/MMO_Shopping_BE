# POST /api/v1/partner/orders

Xem [quy ước chung](README.md).

## Endpoint

`POST /api/v1/partner/orders`

## Mô tả

Đối tác đặt mua 1 tài khoản TikTok tự động bằng số dư ví VND nội bộ theo đúng giá niêm yết của tài khoản đó trên shop (`InventoryItem.price`). Hợp đồng theo spec 008; việc triển khai đang thực hiện.

## Request

Header bắt buộc: `X-API-Key` (scope `orders:write`), `Idempotency-Key` (dài 8–120 ký tự). Body JSON: `{ inventoryItemId: string (UUID, bắt buộc), partnerReference?: string }`. Không còn `productVariantId`, `quantity`; gửi các trường này bị từ chối `400 VALIDATION_ERROR` (`forbidNonWhitelisted`).

## Validation

`Idempotency-Key` dài 8–120 ký tự (thiếu trả `400 INVALID_IDEMPOTENCY_KEY`). `inventoryItemId` bắt buộc, đúng định dạng UUID; `partnerReference` tối đa 120 ký tự nếu có.

## Response

`201` `createApiResponse({ order: { id, orderNumber, partnerReference, partnerApiKeyId, subtotal, discountAmount, totalAmount, refundedAmount, currency, status, paymentStatus, paymentMethod, placedAt, paidAt, deliveredAt, items } })`. Replay cùng `Idempotency-Key` & body trả nguyên metadata đã lưu (không trừ ví lần 2). Lỗi thường gặp: `400 INSUFFICIENT_BALANCE`, `409 IDEMPOTENCY_CONFLICT`, `409 DUPLICATE_PARTNER_REFERENCE`, `400 INVENTORY_NOT_AVAILABLE` (tài khoản không còn bán, giá 0, Kho ngừng bán hoặc Kho Buff `buff-*`). `items[]` có `productId`; `variantName`, `sku` là `null`.

## Ràng buộc nghiệp vụ

Giá thanh toán lấy trực tiếp từ `InventoryItem.price` đọc lại trong giao dịch (> 0); tài khoản không còn đang bán → `400 INVENTORY_NOT_AVAILABLE` (cùng mã với checkout website), không cấp tài khoản khác. Một đơn đối tác mua đúng 1 tài khoản TikTok, trừ ví qua `FinanceService.debit` và đánh dấu `Order.status = COMPLETED`, `paymentStatus = PAID`, `paymentMethod = WALLET`, `orders.idempotency_key = null` (tránh đụng global unique, dùng `idempotency_records`). `partnerReference` duy nhất trên phạm vi `accountId`.

## Idempotency

`IdempotencyService.begin(manager, 'partner-checkout:' + accountId, idempotencyKey, hash, accountId)` bằng `INSERT ... ON CONFLICT DO NOTHING`. Lưu `responseBody` chỉ chứa metadata an toàn.

## Transaction & concurrency

Toàn bộ chạy trong **1 ACID transaction**: `IdempotencyService.begin` → khóa `Account -> PartnerAccess -> PartnerApiKey` (`pessimistic_write`) xác thực lại trạng thái/scope → kiểm tra trùng `partnerReference` → khóa `InventoryItem` (`pessimistic_write`) và chuyển `SOLD` → tạo `Order` & `OrderItem` → `FinanceService.debit` → `IdempotencyService.complete`.

## Dữ liệu nhạy cảm

Response `POST /orders` và `idempotency_records.response_body` **tuyệt đối không chứa payload giải mã hay `costPrice`**. Bàn giao payload thực hiện qua `GET /api/v1/partner/orders/{id}/delivery`.

## Audit

Lưu `partnerApiKeyId`, `partnerReference`, ledger `WalletTransaction` (`ORDER_PAYMENT`) và `partner_request_logs` không chứa secret.
