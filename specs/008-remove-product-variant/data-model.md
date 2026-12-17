# Data Model: Bỏ biến thể sản phẩm

Migration: `src/database/migrations/1796800300000-RemoveProductVariants.ts`. Quyết định ở [research.md](research.md).

## Sơ đồ đích

```mermaid
erDiagram
  products ||--o{ inventory_items : "Kho chứa tài khoản"
  products ||--o{ order_items : "dòng đơn tham chiếu Kho"
  carts ||--o{ cart_items : ""
  inventory_items ||--o{ cart_items : "mỗi dòng giỏ 1 tài khoản"
  order_items ||--o{ inventory_items : "tài khoản đã giao/giữ"
```

## products (Kho)

| Cột | Thay đổi | Ghi chú |
|---|---|---|
| `warranty_duration_days int NULL` | **Thêm**, `CHECK (warranty_duration_days IS NULL OR warranty_duration_days >= 0)` | `NULL` = không bảo hành. Backfill `MAX` của biến thể (R2) |
| các cột khác | giữ | `base_price`, `minimum_selling_price` giữ vì Buff dùng `basePrice` |

Entity `Product`: bỏ relation `variants`; thêm `@OneToMany(() => InventoryItem, i => i.product) inventoryItems` chỉ khi cần cho truy vấn (không bắt buộc).

## inventory_items (tài khoản)

| Cột | Thay đổi | Ghi chú |
|---|---|---|
| `product_id uuid NOT NULL` | **Thêm**, FK `products(id)` `ON DELETE NO ACTION` | Backfill từ `product_variants.product_id` |
| `price numeric(19,4) NOT NULL` | **Thêm**, `CHECK (price >= 0)` (`chk_inventory_items_price`) | Backfill từ `product_variants.price`. Bán khi `> 0` |
| `product_variant_id` | **Xóa** cùng FK và `idx_inventory_items_product_variant_id` | |
| index | **Thêm** `idx_inventory_items_product_status (product_id, status)`, `idx_inventory_items_status_price (status, price)` | Lưới và đếm tồn |

Quy tắc:
- Tạo: `productId` (Kho TikTok, chưa xóa), `price` (decimal string ≥ 0), payload bắt buộc.
- Sửa `productId`, `price`: chỉ khi `status ∈ {AVAILABLE, VOID}`; `RESERVED`/`SOLD` → `409 CONFLICT`.
- Đang bán (sellable) = `status = AVAILABLE` ∧ `price > 0` ∧ Kho `ACTIVE` ∧ Kho chưa xóa ∧ slug Kho không bắt đầu `buff-`.

Trạng thái (không đổi): `AVAILABLE → RESERVED → SOLD`, `RESERVED → AVAILABLE` (QR hết hạn/hủy), `AVAILABLE → SOLD` (ví, Partner, bảo hành thay thế), `AVAILABLE ↔ VOID` (admin). `SOLD` không quay lại.

## cart_items

| Cột | Thay đổi | Ghi chú |
|---|---|---|
| tất cả dòng cũ | **Xóa** (`DELETE FROM cart_items`) | Không suy ra tài khoản (R4) |
| `inventory_item_id uuid NOT NULL` | **Thêm**, FK `inventory_items(id)` `ON DELETE CASCADE` | |
| unique | `uq_cart_items_cart_inventory_item (cart_id, inventory_item_id)` thay `uq_cart_items_cart_variant` | |
| `product_variant_id`, `quantity`, `chk_cart_items_quantity` | **Xóa** | |

## order_items

| Cột | Thay đổi | Ghi chú |
|---|---|---|
| `product_id uuid NOT NULL` | **Thêm**, FK `products(id)` `ON DELETE NO ACTION`, index `idx_order_items_product_id` | Backfill từ biến thể |
| `variant_name`, `sku` | `DROP NOT NULL` | Đơn cũ giữ giá trị; đơn mới `NULL` |
| `product_variant_id` | **Xóa** cùng FK | |
| `quantity`, `unit_price`, `total_amount`, CHECK | giữ | Đơn mới luôn `quantity = 1`, `unit_price = inventory_items.price` lúc khóa |

Snapshot đơn mới: `productId`, `productName = products.name`, `unitPrice`, `totalAmount = unitPrice`, `warrantyExpiresAt = paidAt/now + products.warranty_duration_days` (giữ cách tính hiện tại).

## product_variants

**Drop** bảng, sau đó drop enum type của `status` và `fulfillment_type` nếu không còn cột nào dùng (tên type tra trong migration `1787639706841-ExpandSchemaForSupportFlow.ts`).

## Thứ tự `up`

1. Kiểm tra tiền điều kiện: không có `inventory_items`/`order_items` trỏ vào biến thể không tồn tại (nếu có, `throw` kèm số dòng).
2. Thêm cột nullable `products.warranty_duration_days`, `inventory_items.product_id`, `inventory_items.price`, `order_items.product_id`.
3. Backfill bằng `UPDATE ... FROM product_variants`.
4. `SET NOT NULL`, thêm CHECK, FK, index.
5. `DELETE FROM cart_items`; đổi cột giỏ.
6. `order_items.variant_name`, `sku` `DROP NOT NULL`.
7. Drop FK + cột `product_variant_id` ở `inventory_items`, `order_items`, `cart_items`; drop bảng `product_variants`; drop enum type.

`down` theo R10.

## Đối soát trước/sau (quickstart bước 6)

- `COUNT(*)` `inventory_items` theo `status`; `SUM(cost_price)`.
- `COUNT(*)`, `SUM(total_amount)` của `order_items`.
- Sau `up`: `COUNT(*) WHERE price IS NULL OR product_id IS NULL` = 0; với mọi tài khoản, `price` = giá biến thể cũ (so bằng bảng tạm chụp trước khi chạy trên bản sao).
