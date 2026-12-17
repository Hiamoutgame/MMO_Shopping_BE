> Nguồn: `docs/database/entities.md` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.

# Thiết Kế Database Entities Cho MMO Shopping

> Stack: PostgreSQL + TypeORM code-first trên NestJS.
> Domain: shop hàng số, ví nội bộ, voucher, Buff tương tác, ticket hỗ trợ và bảo hành.

> **Phạm vi đích — 23/10/2026:** Shop có một chủ thể bán hàng; `ADMIN` là chủ shop, `USER` là khách. Product (Kho)/inventory thuộc shop (đã bỏ variant theo spec 008, chốt 17/12/2026; `Product` có `warrantyDurationDays`, `InventoryItem` có `productId` và `price`), không thêm `sellerId` hoặc bảng shop để chia kho. Đây là thiết kế dữ liệu cốt lõi, chưa liệt kê toàn bộ entity mở rộng trong source. Seller cũ và chênh lệch giữa migration với entity `Order` phải kiểm kê trước khi dọn; không được suy ra DB đang chạy chỉ có các bảng trong tài liệu này. Xem [nghiệp vụ](../../004-single-owner-shop/contracts/business/single-owner-shop.md), [plan chuyển dữ liệu](../../004-single-owner-shop/history/plan-single-owner-shop.md), [rule](rule-business.md).

## 1. Kết Luận Thiết Kế

Thiết kế không còn giới hạn ở 17 entity ban đầu. Sau khi so với `userStory.md`, V1 cần thêm auth session, voucher redemption, endpoint tools, ticket, bảo hành, outbox và audit.

- `Voucher`: mã giảm giá khi checkout.

> Hệ "mã tiếp sức" cũ (`AutomationModule`, `SupportCodeRequest`, `SupportDispatch`, route `/v1/support-code-requests`) đã gỡ khỏi code ngày 2026-12-13. Nghiệp vụ tương ứng hiện là Buff tương tác (`buff-tuong-tac`). Bảng `support_code_requests`, `support_dispatches` và giá trị `OrderType.SUPPORT_CODE` vẫn còn trong DB để đọc dữ liệu cũ, chờ kiểm tra rồi mới drop.

Rating/review chưa thuộc V1, nên filter theo rating chuyển sang V2.

## 2. Quy Ước Chung

| Quy ước         | Chuẩn                                                                      |
| :-------------- | :------------------------------------------------------------------------- |
| Primary key     | `uuid`, `gen_random_uuid()`/`@PrimaryGeneratedColumn('uuid')`              |
| Timestamp       | `timestamptz`                                                              |
| Money           | `numeric(19,4)` trong DB, `string` trong TS entity                         |
| Currency        | `char(3)`, mặc định `VND`                                                  |
| Table/column    | `snake_case`, table số nhiều                                               |
| Entity/property | `PascalCase` class, `camelCase` property                                   |
| Soft delete     | Master/config entity dùng `deletedAt`; transaction/audit không soft delete |
| Secrets         | payload hàng số và credentials tools phải lưu dạng mã hóa                  |

## 3. Enum

| Enum                       | Giá trị                                                                     |
| :------------------------- | :-------------------------------------------------------------------------- |
| `AccountStatus`            | `ACTIVE`, `INACTIVE`, `SUSPENDED`                                           |
| `ProductStatus`            | `DRAFT`, `ACTIVE`, `INACTIVE`, `ARCHIVED`                                   |
| `FulfillmentType`          | `AUTO`, `MANUAL`, `EXTERNAL`                                                |
| `InventoryStatus`          | `AVAILABLE`, `RESERVED`, `SOLD`, `VOID`                                     |
| `OrderType`                | `STANDARD`, `SUPPORT_CODE` (legacy, không còn tạo mới)                      |
| `OrderStatus`              | `PENDING`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED` |
| `PaymentStatus`            | `PENDING`, `PAID`, `FAILED`, `REFUNDED`                                     |
| `DiscountType`             | `PERCENTAGE`, `FIXED_AMOUNT`                                                |
| `PaymentProvider`          | `VNPAY`, `MOMO`, `ZALOPAY`, `BANK_TRANSFER`                                 |
| `PaymentType`              | `DEPOSIT`, `REFUND`                                                         |
| `PaymentTransactionStatus` | `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`                               |
| `WalletTransactionType`    | `CREDIT`, `DEBIT`                                                           |
| `WalletTransactionStatus`  | `PENDING`, `COMPLETED`, `FAILED`, `REVERSED`                                |
| `IntegrationAuthType`      | `NONE`, `API_KEY`, `BEARER_TOKEN`, `HMAC`                                   |
