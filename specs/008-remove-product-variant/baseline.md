# Baseline 008 (trước khi sửa code, 2026-12-17)

- `npm run build`: pass.
- `npx jest src/modules`: Test Suites 37 passed, 3 skipped (40); Tests 302 passed, 36 skipped (338).

## File còn `ProductVariant|productVariantId|product_variant`

src/database/migrations/1787639706841-ExpandSchemaForSupportFlow.ts
src/database/migrations/1787639706843-AddCatalogIndexes.ts
src/modules/catalog/catalog.module.ts
src/modules/catalog/entities/product.entity.ts
src/modules/catalog/entities/product-variant.entity.ts
src/modules/catalog/services/catalog.service.spec.ts
src/modules/catalog/services/catalog.service.ts
src/modules/catalog/services/catalog-query.service.ts
src/modules/commerce/entities/order-item.entity.ts
src/modules/commerce/services/commerce.service.spec.ts
src/modules/commerce/services/commerce.service.ts
src/modules/finance/services/direct-payment.integration.spec.ts
src/modules/finance/services/direct-payment-handler.service.spec.ts
src/modules/finance/services/direct-payment-handler.service.ts
src/modules/inventory/dto/create-inventory-item.dto.ts
src/modules/inventory/dto/inventory-import.dto.ts
src/modules/inventory/dto/query-inventory-items.dto.ts
src/modules/inventory/dto/update-inventory-item.dto.ts
src/modules/inventory/entities/inventory-item.entity.ts
src/modules/inventory/services/inventory.service.spec.ts
src/modules/inventory/services/inventory.service.ts
src/modules/inventory/services/inventory-import.service.ts
src/modules/inventory/utils/inventory-response.ts
src/modules/partner/dto/partner-commerce.dto.ts
src/modules/partner/partner.module.ts
src/modules/partner/services/partner.service.spec.ts
src/modules/partner/services/partner-api-key.service.ts
src/modules/partner/services/partner-commerce.service.ts
src/modules/partner/utils/partner-openapi.util.ts
src/modules/shopping/dto/cart-item.dto.ts
src/modules/shopping/entities/cart-item.entity.ts
src/modules/shopping/services/shopping.service.spec.ts
src/modules/shopping/services/shopping.service.ts
tests/catalog/catalog-admin.spec.ts
tests/commerce/checkout.spec.ts
tests/helpers/test-data.ts
tests/security/api-contract.spec.ts
tests/security/data-leak.spec.ts
tests/security/rbac.spec.ts
tests/shopping/cart.spec.ts
tests/staging/seed.staging.ts

## Kết quả sau 008 (T036, 17/12/2026)

| Kiểm tra | Kết quả |
|---|---|
| `npm run build` | Pass |
| `npx eslint` các module catalog, inventory, shopping, commerce, finance, partner, support + migration 1796800300000 | Không lỗi |
| `npx jest src/modules` | 38 suite đạt, 3 bỏ qua; 321 test đạt, 38 bỏ qua (trước: 302 đạt). `direct-payment.integration.spec.ts` cần `TEST_DATABASE_URL`, chưa chạy |
| Migration up/down/up trên staging Docker local (`:5434/mmo_staging`) | Đạt, cả trên DB cũ có biến thể (lần T002) và DB seed mới (lần T036). Down làm mọi tài khoản trong Kho về giá thấp nhất của Kho, đúng R10 |
| `npm run test:staging` (sau `staging:reset` + seed mới) | 154 đạt, 17 lỗi / 171 test. Cả 17 lỗi đều thuộc nhóm baseline K0a: hoàn tiền (4), envelope QR bọc hai lần (3), nạp ví mức tối thiểu và mã lỗi phát lại callback (4), voucher BUG-008 và ca voucher 100% (2), price engine (4). Không có lỗi mới |
| `grep ProductVariant\|productVariantId\|product_variant` trong `src/` | Chỉ còn ở 2 migration cũ, migration 1796800300000 và test partner cố ý gửi body cũ |

Chưa làm: chạy trên DB thật (cần sao lưu + đối soát theo data-model.md), FE (đợt thiết kế UI).
