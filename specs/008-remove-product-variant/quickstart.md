# Quickstart: kiểm tra 008 trên staging

Chạy trong `MMO_Shopping_BE`. Staging Docker theo `MMO_Shopping_FE/docs/ke-hoach-kinh-doanh.md` mục K0a (DB `127.0.0.1:5434/mmo_staging`). Không chạy trên DB Neon dùng chung.

## 1. Kiểm tra tĩnh

```bash
npm run build
npx eslint src/modules/{catalog,inventory,shopping,commerce,finance,partner,support} src/database/migrations/1796800300000-RemoveProductVariants.ts
npx jest src/modules
grep -rn "ProductVariant\|productVariantId\|product_variant" src --include=*.ts | grep -v "database/migrations/17[0-8]"   # chỉ còn migration 1796800300000
```

Kỳ vọng: build và lint sạch; Jest đạt; grep chỉ còn tham chiếu trong migration mới.

## 2. Migration up/down/up

```bash
npm run staging:reset && npm run staging:up
npm run staging:migrate            # up toàn bộ, gồm 1796800300000
node scripts/staging/env.mjs run npm run typeorm:migration:revert   # down 1796800300000
npm run staging:migrate            # up lại
```


## 3. Seed và test tự động

```bash
npm run staging:seed-admin && npm run staging:seed
npm run test:staging
```

Kỳ vọng: không còn test lỗi do variant; so với baseline K0a (146 đạt / 18 lỗi) không có lỗi mới ngoài các lỗi đã biết.

## 4. Kịch bản tay (API)

1. Admin tạo Kho `PATCH`/`POST /admin/products` với `warrantyDurationDays: 7`.
2. Admin tạo A (`price 100000`) rồi B (`price 120000`) bằng `POST /admin/inventory-items`.
3. `GET /listings?productId=<Kho>` → hai ô, giá riêng, không có `costPrice`/payload ([GET_listings.md](contracts/GET_listings.md)).
4. U1 `POST /cart/items {inventoryItemId: B}` hai lần → `GET /cart` có một dòng.
5. U1 `POST /checkout` → ví giảm 120.000đ; `GET /orders/:id` dòng đơn `productId` = Kho, `unitPrice` 120000; B `SOLD`, A `AVAILABLE`.
6. U2 thêm B vào giỏ trước bước 5, checkout sau → `400 INVENTORY_NOT_AVAILABLE`, ví U2 không đổi, không nhận A.
7. `POST /admin/products/:id/variants` → `404`.

## 5. QR và Partner

- `POST /checkout/direct` với giỏ có B → B `RESERVED` gắn đơn, A vẫn trên lưới; worker hết hạn → B `AVAILABLE`.
- `POST /partner/orders {inventoryItemId: A}` → đơn có A; gửi `{productVariantId, quantity}` → `400`.

## 6. Trước khi chạy trên DB thật

Sao lưu, chạy trên bản sao, đối soát theo mục "Đối soát trước/sau" trong [data-model.md](data-model.md), rồi mới chạy thật. Đợt 008 không chạy trên DB thật.
