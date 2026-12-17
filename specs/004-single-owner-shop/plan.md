# Implementation Plan: Mô hình một chủ shop, tạm ngừng seller, hai dịch vụ chính

**Branch**: `004-single-owner-shop` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-single-owner-shop/spec.md`

## Summary

Mảng này đưa MMO Shopping về mô hình **một chủ shop**: `ADMIN` bán và vận hành, `USER` mua;
role `SELLER` tạm ngừng (API trả `410 FEATURE_RETIRED`, quyền hiệu lực `USER`, dữ liệu lịch sử
giữ nguyên). Shop cung cấp đúng hai dịch vụ: **Bán tài khoản TikTok** (lưới tài khoản, ảnh
từng tài khoản) và **Buff tương tác** (refactor từ *Chung Sức*, giữ route `/v1/campaigns`),
đồng thời tách bạch mã voucher, mã mời game, giới thiệu Hoàn Phí 247 và mã seller. Nạp tiền
ví qua SePay là phần đã hoàn thiện đi kèm.

**Trạng thái triển khai (căn cứ [plan gốc](history/plan-single-owner-shop.md) và
[bản ghi thay đổi](history/changes/seller-role-disabled-2026-10-23.md))**

| Hạng mục | Trạng thái |
| --- | --- |
| Chặn role seller mới, API seller trả 410, seed/pricing không dùng seller, FE dùng USER/ADMIN | Đã triển khai (tạm ngừng) |
| Quyền hiệu lực của account seller cũ là `USER`; guard đọc role từ session DB | Đã triển khai |
| Nạp ví SePay, trace, đối soát, ledger append-only | Đã triển khai ([bản ghi](history/changes/sepay-deposit-2026-10-23.md)) |
| Buff tương tác: campaign, yêu cầu `PENDING`, chống trùng mã, đổi trạng thái admin | Đã triển khai (chưa có tools/tính tiền) |
| Bán tài khoản TikTok dạng lưới, ảnh từng tài khoản (REQ-02, REQ-03) | Còn mở (yêu cầu mới 03/12/2026) |
| Kiểm kê DB, migration chuyển seller → USER, thu hồi session | Còn mở |
| Archive/drop bảng seller | Còn mở (bước riêng, không bắt buộc) |
| Bảo vệ admin hoạt động cuối cùng; rà guard analytics | Còn mở |
| Rà voucher có `applicableRoles` chỉ chứa `SELLER` | Còn mở |
| Bỏ tier giá (`PriceTier`, `PriceRule`) khỏi Price Engine, Buff tự tính giá. Shop không dùng tier, [quyết định 16/12/2026](history/changes/price-tier-removed-2026-12-16.md) | Còn mở (K5) |
| Dọn FE (`sellersAPI`, kiểu seller), kiểm thử tích hợp DB và e2e | Còn mở |

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js); Markdown cho tài liệu

**Primary Dependencies**: NestJS 11, TypeORM, `class-validator`, `class-transformer`,
`@nestjs/swagger`; frontend (repo riêng `MMO_Shopping_FE`) React 19, Vite, TypeScript

**Storage**: PostgreSQL (TypeORM code-first; tiền `numeric(19,4)`; `synchronize: false`)

**Testing**: Jest (`npm test -- --runInBand`), `npm run build`, `npm run lint`; integration
SePay cần `TEST_DATABASE_URL` trỏ DB thử; FE `npm run lint`, `npm run build`

**Target Platform**: Linux server (Docker Compose, backend chạy với Neon, webhook SePay qua HTTPS)

**Project Type**: web-service (backend modular monolith) + web app frontend

**Performance Goals**: Không đặt ngưỡng độ trễ; tập trung tính đúng đắn (transaction,
idempotency, concurrency). [NEEDS CLARIFICATION: chưa có số liệu tải cho Buff tương tác khi có tools.]

**Constraints**: Không sửa migration cũ, không `synchronize: true`; migration seller phát hành
hai lần (chuyển quyền trước, drop sau); không bật lại API seller thiếu kiểm soát; không tạo
`sellerId`/`shopId`/tenant; payload hàng số và mã mời không lộ; không chạy seed/SQL trên DB
thật khi chưa có backup

**Scale/Scope**: 7 user story; 30 FR; 3 file nghiệp vụ, 1 hợp đồng API, 1 plan gốc, 2 bản ghi
thay đổi, 3 tài liệu nghiên cứu, 5+2 ghi chú, 1 báo cáo lỗi lịch sử

## Constitution Check

GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.

Đối chiếu [Hiến pháp](../../.specify/memory/constitution.md) (Version 1.0.0, ratified 2026-12-05).

| # | Nguyên tắc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | `FR-001`, `FR-002`, `FR-004`, `FR-024`; guard đọc role từ session DB; **thiếu** `FR-023` (admin cuối) và `FR-025` (guard analytics) | **PASS có điều kiện** — hai FR còn mở là việc ưu tiên |
| II | Tiền và hàng nhất quán trong transaction | `FR-020`, `FR-021`, `FR-022` (row lock, idempotency, ledger append-only); Buff tương tác chưa trừ ví nên chưa phát sinh rủi ro | **PASS** |
| III | Dữ liệu nhạy cảm không lộ | `FR-009` (payload kho), `FR-014` (mã mời mã hoá + che); báo cáo không đưa secret | **PASS** |
| IV | Schema đổi bằng migration, không sửa lịch sử | `FR-026..028`: migration mới, tách hai lần phát hành, giữ bảng seller; chưa có migration nào được viết | **PASS (cam kết)** |
| V | Phân tầng module và helper | Giữ `sellers` chỉ là controller 410 + entity lịch sử; Price Engine không import seller | **PASS** |
| VI | API contract thay đổi có kiểm soát | [Hợp đồng API](contracts/api-single-owner-shop.md) mô tả 410 và role; hợp đồng đầy đủ endpoint nằm ở các mảng 001–003 | **PASS** |
| VII | Bằng chứng trước khi khẳng định | Mọi FR gắn nhãn Đã làm / Còn mở theo bản ghi; điểm mâu thuẫn ghi `NEEDS CLARIFICATION`; chưa chạy DB thật nên không khẳng định đã xác minh runtime | **PASS** |

### Ràng buộc kỹ thuật và quy trình

| # | Hạng mục | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| R1 | Stack NestJS + TypeORM + PostgreSQL | Technical Context | **PASS** |
| R3 | Migration up/down/up trên DB test sạch | Task Phase 9 trong `tasks.md` (chưa làm) | **PASS (kế hoạch)** |
| R6 | Access-control test | `tests/security/rbac.spec.ts`, Phase 3, Phase 8 | **PASS (kế hoạch)** |
| W1–W5 | Spec/plan/tasks trong `specs/004-single-owner-shop/`; `history/` chỉ sửa link | Tài liệu bản ghi giữ nguyên nội dung | **PASS** |

**Kết luận Constitution Check**: PASS có điều kiện (nguyên tắc I). Không có vi phạm cần ghi vào
Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/004-single-owner-shop/
├── plan.md                         # File này
├── spec.md                         # 7 user story, 30 FR, 8 SC
├── tasks.md                        # Task theo user story
├── contracts/
│   ├── api-single-owner-shop.md    # docs/api/single-owner-shop.md
│   └── business/
│       ├── single-owner-shop.md    # docs/business/single-owner-shop.md (cập nhật 03/12/2026)
│       ├── buff-tuong-tac.md       # docs/business/buff-tuong-tac.md
│       └── sepay-deposit.md        # docs/business/sepay-deposit.md
└── history/                        # Bản lưu: chỉ sửa link
    ├── plan-single-owner-shop.md   # docs/plan/single-owner-shop.md
    ├── changes/                    # seller-role-disabled-2026-10-23.md, sepay-deposit-2026-10-23.md
    ├── research/                   # hoanphi247-*.md/.json, các phương pháp lưu account
    ├── note/                       # 26-08-*.md, FE implement plan.md, plan/dau_api.md, plan/image.png
    └── bugs/                       # login-timeout-investigation-2026-10-22.md
```

Ghi chú: các link tới file FE/BE đã bị xoá/đổi tên (`SellerDashboardPage.tsx`,
`chung-suc.dto.ts`, `chung-suc-seed.service.ts`, `BuffCampaignsPage.tsx`) được chuyển thành
chú thích “file không còn trong repo” vì link gốc đã gãy từ trước.

### Source Code (repository root)

```text
src/
├── app.module.ts                    # Vẫn nạp SellersModule (giữ namespace 410), BuffTuongTacModule, CashbackModule
├── common/
│   ├── auth/account-role.ts         # ACTIVE_ROLE_CODES, getEffectiveRoleCode
│   ├── guards/                      # jwt-auth.guard.ts, roles.guard.ts, account-role-compatibility.spec.ts
│   └── crypto/crypto.service.ts     # mã hoá/hash mã mời và payload
├── database/
│   ├── migrations/                  # AddChungSucSystem, ReshapeChungSucForInviteCodes, AddSepayDepositTracing…
│   └── seeds/                       # buff-tuong-tac-seed.service.ts, run-seed.ts (không tạo seller)
└── modules/
    ├── sellers/                     # controller 410 + entity lịch sử (seller-profile, referral-code, click)
    ├── identity/                    # account.service (resolveAssignableRole), role.service, auth.service, DTO
    ├── pricing/                     # PriceEngineService (đã gỡ seller), PricingController
    ├── buff-tuong-tac/              # BuffCampaign, BuffParticipant, service/controller /v1/campaigns
    ├── cashback/                    # Hoàn Phí 247 theo từng account
    ├── coupons/                     # voucher/coupon
    ├── catalog/ , inventory/        # Bán tài khoản TikTok: sản phẩm, biến thể, kho
    ├── finance/                     # DepositService, SepayClientService, FinanceService.reconcile
    └── analytics/                   # ProfitRecord; controller chưa có guard cấp class
tests/
├── buff-tuong-tac/campaign.spec.ts
├── security/rbac.spec.ts, data-leak.spec.ts
└── auth/auth-flow.spec.ts, commerce/, catalog/, business-rules/
scripts/seed-roles.js, seed-admin.js
```

**Structure Decision**: Không thêm module backend mới cho mảng này. Phần `Bán tài khoản TikTok`
dùng `catalog` + `inventory`; phần ảnh từng tài khoản [NEEDS CLARIFICATION: nơi lưu và API tải
ảnh chưa quyết định] sẽ được quyết định riêng khi triển khai REQ-03. Các thay đổi migration
(nếu có) đặt trong `src/database/migrations/` theo hiến pháp.

## Complexity Tracking

Không có vi phạm hiến pháp cần biện minh.
