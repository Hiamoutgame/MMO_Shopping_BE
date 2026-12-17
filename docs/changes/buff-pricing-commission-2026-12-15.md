# Giá Buff tương tác theo hoa hồng — 15/12/2026

Nghiệp vụ: [buff-tuong-tac.md](../business/buff-tuong-tac.md) mục 8, BR-BT-21..25. API: [PATCH pricing-settings](../../specs/004-single-owner-shop/contracts/api/PATCH_admin_campaigns_pricing_settings.md).

## Thay đổi

| Phần | Nội dung |
| --- | --- |
| DB | Không có migration. Cấu hình lưu ở `system_settings` khóa `settings.buff_pricing` |
| BE | `buff-pricing.ts` (công thức), `GET`/`PATCH /admin/campaigns/pricing-settings`, `GET /admin/campaigns/provider-services`, cron `refreshPrices` mỗi giờ, chặn dịch vụ không có giá nhập. Tạo/sửa gói không nhận `pricePerThousand` nữa. `GET /campaigns/active` trả `pricePerThousand` |
| FE | `/admin/buff`: khung "Cách tính giá bán", form gói hiện giá bán dự kiến thay cho ô nhập giá. Trang khách giao Gemini: `MMO_Shopping_FE/docs/gemini-header-buff-tasks.md` |
| Cấu hình | `.env` đổi tên `TANGTUONGTACVIET_URI`/`TANGTUONGTACVIET_API_KEY` thành `TANG_TUONG_TAC_API_URL`/`TANG_TUONG_TAC_API_KEY` cho khớp code |

## Kiểm tra

| Kiểm tra | Kết quả |
| --- | --- |
| `npx jest` (BE) | 48 suite đạt, 3 bỏ qua; 292 test đạt, 36 bỏ qua |
| `tsc -p tsconfig.build.json` (BE) | 0 lỗi |
| `tsc -b`, `eslint`, `vite build` (FE) | 0 lỗi |

## Chưa kiểm chứng

- Lưu cấu hình và tính lại giá trên DB thật.
- `rate` của nhà cung cấp là giá cho 1.000 lượt.
- Khách đặt buff chưa bị trừ ví: chưa được mở bán.
