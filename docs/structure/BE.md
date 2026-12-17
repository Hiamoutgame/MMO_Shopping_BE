# Kiến Trúc Backend NestJS

> Stack: NestJS, PostgreSQL, TypeORM code-first, TypeScript.
> Tài liệu gốc: `docs/database/entities.md`, `docs/database/userStory.md`, `docs/rule/schema.md`, `docs/rule/helper.md`.

> **Mô hình chuẩn — 23/10/2026:** [Shop một chủ](../business/single-owner-shop.md): `ADMIN` chính là chủ shop, quản lý hàng/kho/đơn; `USER` mua hàng. Sơ đồ cốt lõi dưới đây chưa bao quát mọi module mở rộng trong source. `AppModule` hiện còn nạp `SellersModule`, pricing, campaign và seed; Namespace seller hiện trả 410, Price Engine/SeedModule đã tháo phụ thuộc seller; module/entity cũ giữ lịch sử. Xem [đối chiếu API](../api/single-owner-shop.md) và [plan](../plan/single-owner-shop.md) để tháo đúng thứ tự. Xem [trạng thái triển khai tạm ngừng](../changes/seller-role-disabled-2026-10-23.md); chưa chuyển dữ liệu hoặc xóa schema.

## 1. Tổng Quan

Backend được tổ chức theo **modular monolith, DDD-inspired**. Mỗi module sở hữu entity của bounded context tương ứng, còn workflow liên module đi qua service/port rõ ràng.

```mermaid
graph TD
    Identity[IdentityModule]
    Catalog[CatalogModule]
    Inventory[InventoryModule]
    Shopping[ShoppingModule]
    Commerce[CommerceModule]
    Finance[FinanceModule]
    Integration[IntegrationModule]
    Support[SupportModule]
    System[SystemModule]
    Cashback[CashbackModule]

    Commerce --> Identity
    Commerce --> Catalog
    Commerce --> Inventory
    Commerce --> Shopping
    Commerce --> Finance
    Support --> Identity
    Support --> Commerce
    Support --> Inventory
    System --> Identity
    Cashback --> Identity
```

Nguyên tắc chính:

- `CommerceModule` điều phối checkout/order/voucher.
- `FinanceModule` sở hữu ví, payment transaction và ledger.
