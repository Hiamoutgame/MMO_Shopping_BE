# Implementation Plan: Mua sắm, thương mại, tài chính và kho hàng

**Branch**: `002-shopping-commerce-finance` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-shopping-commerce-finance/spec.md`

## Summary

Mảng này gom bốn module backend phục vụ luồng mua hàng và tiền của shop một chủ:

- **shopping**: giỏ hàng, yêu thích, lượt xem sản phẩm (`US-USR-08..10`).
- **commerce**: checkout bằng ví, đơn hàng, hoàn tiền, voucher (`US-USR-12..15`, `US-ADM-04`).
- **finance**: ví, ledger, nạp tiền SePay (QR + webhook), callback payment provider, đối soát
  (`US-USR-11`, `US-USR-14`, `US-ADM-05`).
- **inventory**: kho hàng số do `ADMIN` quản lý, payload mã hoá (`US-ADM-02`).

Mảng không thêm hành vi mới: nó chuẩn hoá 33 hợp đồng endpoint vào `contracts/` và ghi lại
tiêu chí rà soát/kiểm thử cho code đã có. Tiền và hàng nhất quán trong một DB transaction,
idempotent theo `Idempotency-Key`/khoá duy nhất của provider (`BIZ-10..16`).

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js), Markdown cho tài liệu

**Primary Dependencies**: NestJS 11 (`@nestjs/common`, `@nestjs/typeorm`, `@nestjs/config`,
`@nestjs/swagger`), TypeORM, `class-validator`, `class-transformer`; SePay (webhook +
API sync) qua `SepayClientService`

**Storage**: PostgreSQL (TypeORM, `synchronize: false`); `numeric(19,4)` cho tiền,
`timestamptz`, `uuid`; ledger append-only bằng trigger `trg_wallet_transactions_append_only`;
CHECK `balance >= 0`, `chk_wallet_transactions_balance_math`

**Testing**: Jest (`npm run test`); đã có `deposit.integration.spec.ts`,
`sepay-client.service.spec.ts`, `inventory.service.spec.ts`; chưa thấy spec cho shopping và
commerce trong `src/modules/`. `npm run build` và `npm run lint` bắt buộc trước khi giao.

**Target Platform**: Linux server (docker compose, Neon PostgreSQL); webhook SePay bắt buộc HTTPS

**Project Type**: web-service (backend modular monolith)

**Performance Goals**: không có ngưỡng độ trễ trong nguồn; ràng buộc đặt bằng tính đúng đắn
(transaction, idempotency, concurrency). Chu kỳ sync SePay tự động 5 phút
(`SEPAY_AUTO_SYNC_INTERVAL_MS`), FE poll lệnh nạp 4 giây.

**Constraints**: không gọi HTTP external API trong DB transaction; tiền là decimal string;
payload hàng số mã hoá, redact trong response/log/audit; cấu hình SePay và giới hạn nạp qua
biến môi trường (`SEPAY_*`, `DEPOSIT_*`)

**Scale/Scope**: 4 module, 33 file hợp đồng endpoint (8 shopping, 13 commerce, 8 finance,
4 inventory), 9 quy tắc nạp tiền `DEP-01..09`, 5 bất biến chống sai tiền

## Constitution Check

GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.

Đối chiếu [hiến pháp](../../.specify/memory/constitution.md) (Version 1.0.0).

| # | Nguyên tắc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | `FR-005`, `FR-008`, `FR-010`, `FR-025`; endpoint `/admin/...` chỉ `ADMIN`, endpoint khách lấy account từ token, admin mua hàng vẫn như khách | **PASS** |
| II | Tiền và hàng nhất quán trong transaction | `FR-006`, `FR-007`, `FR-013`, `FR-020`, `FR-024`, `FR-030`; checkout/refund/callback trong một transaction, khoá ví và inventory | **PASS** |
| III | Dữ liệu nhạy cảm không lộ | `FR-026`, `SC-004`; payload mã hoá, không trả `encryptedPayload`; `rawPayload` webhook chỉ ở API admin | **PASS** |
| IV | Schema đổi bằng migration | Migration `AddSepayDepositTracing` (`src/database/migrations/1792000000000-AddSepayDepositTracing.ts`) đã phát hành; mảng này không đổi schema | **PASS** |
| V | Phân tầng module và helper | Mỗi module có `controllers/`, `services/`, `dto/`, `entities/`, `enums/`; logic tiền ở service | **PASS** |
| VI | API contract thay đổi có kiểm soát | 33 file hợp đồng trong `contracts/`; riêng `sepay-deposit-api.md` gộp nhiều endpoint chưa tách file | **PASS (có ghi chú)** — xem `[NEEDS CLARIFICATION]` trong spec |
| VII | Bằng chứng trước khi khẳng định | Các ghi chú "đối chiếu source 23/10/2026" giữ nguyên câu chữ; chưa khẳng định runtime khi chưa có test | **PASS** |

Ràng buộc kỹ thuật (mục 3 hiến pháp): concurrency test cho wallet debit/inventory reservation
(R4) và idempotency test cho payment callback (R5) tương ứng task trong `tasks.md`; hiện
chỉ thấy `deposit.integration.spec.ts` và `inventory.service.spec.ts`, phần còn lại là task
chưa làm — không đánh dấu PASS cho tới khi có test.

**Kết luận Constitution Check**: PASS về thiết kế; không có vi phạm cần ghi vào Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/002-shopping-commerce-finance/
├── plan.md
├── spec.md
├── tasks.md
├── contracts/
│   ├── shopping/    # 8 file: cart, favorites, product-views
│   ├── commerce/    # 13 file: checkout, orders, refund, vouchers
│   ├── finance/     # 8 file: wallet, deposits, callback, admin ledger, sepay-deposit-api.md
│   └── inventory/   # 4 file: admin inventory items
└── history/         # (trống)
```

### Source Code (repository root)

```text
src/modules/
├── shopping/    # controllers/shopping.controller.ts, services/shopping.service.ts,
│                # entities/{cart,cart-item,favorite,product-view}.entity.ts, dto/
├── commerce/    # controllers/commerce.controller.ts, services/commerce.service.ts,
│                # entities/{order,order-item,voucher,voucher-redemption}.entity.ts, enums/, dto/
├── finance/     # controllers/finance.controller.ts,
│                # services/{finance,deposit,sepay-client}.service.ts (+ .spec),
│                # entities/{wallet,wallet-transaction,payment-transaction,payment-webhook-event}.entity.ts, enums/
└── inventory/   # controllers/admin-inventory.controller.ts, services/inventory.service.ts (+ .spec),
                 # entities/inventory-item.entity.ts, enums/inventory-status.enum.ts
```

**Structure Decision**: Giữ nguyên cấu trúc modular monolith; không tạo thư mục source mới.
Hợp đồng endpoint của bốn module nằm trong `specs/002-shopping-commerce-finance/contracts/`.
Quy ước chung ở [000-foundation](../000-foundation/plan.md); nghiệp vụ nạp tiền SePay ở
[sepay-deposit.md](../004-single-owner-shop/contracts/business/sepay-deposit.md).

## Complexity Tracking

Không có vi phạm; bảng để trống có chủ đích.

## Cập nhật Chặng 1 (15/12/2026 — Sửa bug `/admin/orders` & chuẩn hóa `createApiResponse`)

- **Bug `/admin/orders`**:
  - `CommerceService.serializeOrder()` bổ sung `paymentMethod`, `paidAt`, `email`, `deliveredAt`, `expiresAt`, `paymentCode` (không lộ dữ liệu nhạy cảm) để FE không phải đoán bằng `orderType`.
  - `QueryOrdersDto` hỗ trợ `accountId` dạng string (bao gồm email guest checkout) + `search`, `paymentStatus`, `paymentMethod`; tối ưu `listOrdersInternal` tránh N+1 query `OrderItem`.
  - `CommerceService.updateOrderStatus()` dùng DB transaction + `pessimistic_write` lock, kiểm tra state transition hợp lệ, nhả reservation `InventoryItem` nếu chuyển `PENDING -> CANCELLED`, và ghi audit diff `before`/`after`.
- **Chuẩn hóa envelope**: các endpoint giữ lại của `coupons` và `analytics` bọc `createApiResponse` đồng bộ với FE `httpClient`.

## Cập nhật Chặng 3 (15/12/2026 — QĐ 3: `costPrice`, `InventoryImportPreset`, Import kho TikTok `.txt`/`.xlsx`)

- **Schema (`1796800100000-AddInventoryCostPriceAndImportPresets.ts`)**:
  - Thêm `cost_price numeric(19,4) NULL` (+ check `>= 0`) vào `inventory_items`.
  - Gỡ ràng buộc `chk_inventory_items_preview_images_not_empty` để import hàng loạt acc TikTok không bị chặn khi chưa có ảnh preview (khôi phục lại dạng `NOT VALID` ở `down()`).
  - Tạo bảng `inventory_import_presets` (`name` unique, `source_name`, `file_type`, `config` jsonb, `created_by_account_id`).
- **Tách cứng `payload` vs `publicMetadata` (`BIZ-09`, `BIZ-TIKTOK-02`)**: Backend kiểm tra chặn mọi key nhạy cảm (`password`, `emailPassword`, `cookie`, `2fa`, `secret`, `token`, ...) rơi vào `publicMetadata`; `costPrice` chỉ xuất hiện ở API admin (`InventoryService.toAdminResponse`).
- **Chỉ áp dụng Sản phẩm TikTok (`BIZ-UI-03`)**: `InventoryService` (list/create/update/import) và `PurchaseService` chặn và lọc bỏ sản phẩm nội bộ `buff-*`.
- **FE parse `.xlsx` bằng `read-excel-file`**: Thư viện nhẹ, không phụ thuộc nặng phía trình duyệt, đọc được danh sách sheet & các dòng của `.xlsx` trực tiếp trên client trước khi gửi JSON chuẩn hóa sang preview/import BE.
