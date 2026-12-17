# specs/ — Kho tài liệu theo Spec Kit

Thư mục này là nơi **tài liệu nghiệp vụ đã được chuẩn hoá theo Spec Kit** của dự án MMO Shopping.

Quy ước:

- Mỗi mảng nghiệp vụ là một thư mục `NNN-<domain>/`.
- `spec.md` — đặc tả tính năng/nghiệp vụ (User Stories, Functional Requirements, Success Criteria).
- `plan.md` — kế hoạch triển khai (Technical Context, Constitution Check, cấu trúc).
- `tasks.md` — danh sách task truy được về user story.
- `data-model.md` — thực thể và ràng buộc dữ liệu (khi có).
- `contracts/` — hợp đồng API và tài liệu chuyên môn của mảng đó.
- `history/` — tài liệu lịch sử, bản ghi thay đổi, ghi chú điều tra: chỉ để đối chiếu, không sửa ngược.

> Nguồn gốc: nội dung được **copy** từ `docs/` (05/12/2026). Thư mục `docs/` được giữ nguyên làm nguồn tham chiếu
> và để đối chiếu khác biệt. Khi chỉnh `specs/`, phải cập nhật cả hai nơi hoặc ghi rõ quyết định trong `history/`.

## Bản đồ mảng nghiệp vụ

Xem [kiểm kê implementation và kế hoạch theo session](../docs/plan/spec-implementation-roadmap.md) để biết use case còn thiếu và cách nghiệm thu.

| Thư mục | Nội dung | Nguồn gốc trong `docs/` |
| --- | --- | --- |
| `000-foundation/` | Quy tắc nghiệp vụ, quy ước kỹ thuật, kiến trúc BE/FE, user stories, entities, mục lục API | `rule/`, `structure/`, `database/`, `api/README`, `api/conventions.md` |
| `001-identity-catalog/` | Hợp đồng API identity (đăng ký, đăng nhập, session, quản lý account) và catalog (category, product) | `api/identity/`, `api/catalog/` |
| `002-shopping-commerce-finance/` | Hợp đồng API giỏ hàng, thanh toán đơn, voucher, ví và nạp tiền, kho hàng | `api/shopping/`, `api/commerce/`, `api/finance/`, `api/inventory/` |
| `003-platform/` | Hợp đồng API endpoint tools, ticket/bảo hành, dashboard/báo cáo/audit | `api/integration/`, `api/support/`, `api/system/` |
| `004-single-owner-shop/` | Tính năng chuyển sang mô hình một chủ shop: nghiệp vụ, kế hoạch, bản ghi thay đổi, nghiên cứu, ghi chú | `business/`, `plan/`, `changes/`, `research/`, `note/`, `bugs/`, `api/single-owner-shop.md` |
| `005-admin-panel/` | Trang quản trị toàn quyền cho chủ shop (lợi nhuận, điều chỉnh số dư, nhật ký, cài đặt, nạp thủ công, chống brute force, khuyến mãi nạp, kho hàng loạt, blog, affiliate, email, hiển thị): spec, kế hoạch, hợp đồng API | `business/admin-panel.md`, `research/admin-panel-yetistore1st-2026-12-05.md` |
| [`006-external-integrations/`](006-external-integrations/tangtuongtacviet-api-spec.md) | Hợp đồng Tăng Tương Tác Việt cho mapping gói, gửi đơn và theo dõi trạng thái. | `research/Tăng tương tác .md` |
| [`007-user-partner-api/`](007-user-partner-api/spec.md) | Dự thảo mở rộng dịch vụ USER. Key tự cấp, mua tài khoản qua API bằng ví, dashboard đối tác và đối soát admin. | [Nghiên cứu API B2B](../docs/research/b2b_apikey/b2b.md) |
| [`008-remove-product-variant/`](008-remove-product-variant/spec.md) | Bỏ biến thể sản phẩm: Kho (`Product`) có thời hạn bảo hành, tài khoản (`InventoryItem`) có giá riêng, giỏ/checkout/Partner mua đúng tài khoản, lưới công khai `GET /listings`. Cập nhật spec 001, 002, 004, 005, 007. | [Bản ghi thay đổi](../docs/changes/remove-product-variant-2026-12-17.md) |

## Kiểm tra link

Sau khi chỉnh sửa, chạy script kiểm tra link nội bộ:

```bash
node scripts/check-specs-links.mjs
```

Script trả về danh sách link gãy (exit code 1 nếu có). Liên kết tương đối phải được tính lại
vì tài liệu đã đổi chiều sâu thư mục.
