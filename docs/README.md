# Tài liệu MMO Shopping

Scope: Internal

Bắt đầu từ [bối cảnh nghiệp vụ và yêu cầu khách hàng](business/single-owner-shop.md) để biết phạm vi sản phẩm cập nhật ngày 03/12/2026. Dùng [quy tắc nghiệp vụ](rule/business.md) khi thiết kế và kiểm tra thay đổi.

## Tài liệu kỹ thuật

- [User stories giai đoạn trước](database/userStory.md) và [thiết kế dữ liệu](database/entities.md).
- [Mục lục API](api/README) và [quy ước API](api/conventions.md).
- [Cấu trúc backend](structure/BE.md), [cấu trúc frontend](structure/FE.md), [quy tắc schema](rule/schema.md) và [quy ước frontend](rule/conventions.md).
- [Nạp tiền ví qua SePay](business/sepay-deposit.md), [API nạp tiền](api/finance/sepay-deposit-api.md) và [bản ghi triển khai](changes/sepay-deposit-2026-10-23.md).

## Bảng thuật ngữ (Glossary)

| Thuật ngữ chính thức | Tên gọi cũ / bí danh | Mã nguồn / API tương ứng | Ghi chú |
| --- | --- | --- | --- |
| **Bán tài khoản TikTok** | Bán tài nguyên | `CatalogModule`, `InventoryModule` (`Product`, `ProductVariant`, `InventoryItem`) | Dịch vụ bán tài khoản TikTok theo từng ô cụ thể |
| **Buff tương tác** | Chung Sức (`chung-suc`) | `BuffTuongTacModule` (`BuffCampaign`, `BuffParticipant`), route `/api/v1/campaigns` | Refactor từ module `chung-suc`; giữ nguyên route `/v1/campaigns` và bảng DB `chung_suc_*` để tương thích ngược |
| **Shop một chủ** | `single-owner-shop` | `ADMIN` (chủ shop), `USER` (khách) | Tên tiếng Việt và tiếng Anh của cùng một mô hình |
| **Campaign** | Chung Sức campaign | `/api/v1/campaigns/*` | Prefix URL kế thừa cho dịch vụ Buff tương tác |

## Tài liệu tra cứu theo phạm vi trước đây

- [Buff tương tác](business/buff-tuong-tac.md) ghi lại nghiệp vụ campaign/yêu cầu xử lý (được refactor từ *Chung Sức*; *Bán tài nguyên* nay thống nhất thành **Bán tài khoản TikTok**).
- [Đối chiếu API shop một chủ](api/single-owner-shop.md), [kế hoạch chuyển đổi](plan/single-owner-shop.md) và [bản ghi tạm ngừng role seller](changes/seller-role-disabled-2026-10-23.md) ghi lại đợt chuyển đổi mô hình người bán.
- [Nghiên cứu tích hợp Hoàn Phí 247](research/hoanphi247-workflow-2026-10-23.md) ghi lại luồng tích hợp theo từng tài khoản.
