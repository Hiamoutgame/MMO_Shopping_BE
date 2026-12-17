# Bỏ tier giá — 16/12/2026

## Quyết định

Shop không dùng tier giá (`price_tiers`, `price_rules`). Chủ shop xác nhận ngày 16/12/2026.

## Lý do

- Bán tài khoản TikTok tính tiền từ giá variant (`CommerceService.checkout`), không gọi Price Engine. Theo quyết định D1 trong [kế hoạch kinh doanh](../../../../../MMO_Shopping_FE/docs/ke-hoach-kinh-doanh.md), mỗi tài khoản chỉ bán một lần, nên giảm theo số lượng không có ý nghĩa.
- Giá theo role đã bỏ: `PriceEngineService` luôn dùng `roleCode = 'USER'` (FR-019).
- Price Engine chỉ còn được Buff gọi (`BuffTuongTacService.joinCampaign`, FE `BuffOrderForm`). Giá Buff thật nằm ở `basePrice` của sản phẩm ẩn của gói, tính bằng `buff-pricing.ts`.
- Không có API hay màn hình admin tạo tier. Chỉ seed Buff (`buff-tuong-tac-seed.service.ts`) chèn tier mẫu, có thể đè lên giá Buff mà admin không biết.

## Thay đổi trong specs

- `spec.md`: bỏ việc rà `PriceTier.roleCode` / `PriceRule.applicableRoles` / package khỏi "Phần còn mở" của US5. Thêm ghi chú vào FR-019.
- `plan.md`: tách dòng "còn mở" thành rà voucher `SELLER` và bỏ tier ở K5.
- `tasks.md`: T043 chỉ còn rà voucher có `SELLER`.

Mô tả Price Engine trong [Buff tương tác](../../contracts/business/buff-tuong-tac.md) (BR-BT-09) giữ nguyên vì vẫn đúng với code hiện tại.

## Việc tiếp theo (K5, chưa làm)

1. Kiểm tra bảng `price_tiers` trên DB thật có dòng nào không.
2. Buff tự tính giá bằng `buff-pricing.ts` và có API báo giá riêng. Bỏ Price Engine, `PricingController`, bảng tier/rule bằng migration mới. Bỏ tier mẫu trong seed.
3. Xóa `tests/pricing/price-engine.spec.ts`, `src/test/pricing/price-engine.service.spec.ts` và helper tier trong `tests/helpers/db.ts`. Cập nhật BR-BT-09.
