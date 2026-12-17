# Implementation Plan: Identity và Catalog

**Branch**: `001-identity-catalog` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-identity-catalog/spec.md`

## Summary

Mảng này chuẩn hoá hợp đồng API của hai module nền đã có trong source:

- **identity**: đăng ký, đăng nhập, refresh/logout/logout-all/me với refresh token hash +
  rotate + phát hiện reuse; quản trị account và role cho `ADMIN` (role đích chỉ `USER`,
  `ADMIN`).
- **catalog**: category, product (Kho; bỏ variant theo [spec 008](../008-remove-product-variant/spec.md), 17/12/2026) — API public cho khách (chỉ dữ liệu `ACTIVE`,
  chưa xoá mềm) và API admin cho chủ shop (CRUD + soft delete + `AdminAuditLog`).

Kỹ thuật: tài liệu Markdown theo Spec Kit; 12 file hợp đồng identity và 13 file hợp đồng
catalog (đã xóa 3 file variant theo spec 008) được copy nguyên văn từ `docs/api/` sang `contracts/`, chỉ sửa link tương đối. Mảng
không thêm hành vi runtime mới; các điểm chưa rõ được ghi `[NEEDS CLARIFICATION]` trong
`spec.md`.

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js), Markdown cho tài liệu

**Primary Dependencies**: NestJS 11 (`@nestjs/common`, `@nestjs/core`, `@nestjs/jwt`,
`@nestjs/swagger`, `@nestjs/typeorm`), TypeORM, `class-validator`, `class-transformer`,
`bcryptjs` (xem [000-foundation/plan.md](../000-foundation/plan.md))

**Storage**: PostgreSQL (TypeORM code-first; `numeric(19,4)` cho tiền, `timestamptz`,
`uuid`); `synchronize: false`, thay đổi schema qua migration mới

**Testing**: Jest qua `npm run test`; spec hiện có:
`src/modules/identity/services/auth.service.spec.ts`,
`src/modules/identity/services/account.service.spec.ts`,
`src/modules/catalog/services/catalog.service.spec.ts`; bắt buộc `npm run build` và
`npm run lint` trước khi giao

**Target Platform**: Linux server, base URL `/api/v1`

**Project Type**: web-service (backend modular monolith)

**Performance Goals**: không có ngưỡng trong tài liệu gốc. [NEEDS CLARIFICATION: ngưỡng
độ trễ cho danh sách public `GET /products` nếu cần.]

**Constraints**: envelope `{ success, data, message, errorCode }`; pagination `page`,
`pageSize`; tiền là decimal string; role chỉ `USER`/`ADMIN`; quyền do backend thực thi;
không trả hash/secret

**Scale/Scope**: 25 endpoint (12 identity: 6 `/auth/*`, 6 `/admin/accounts|roles`; 13
catalog: 3 public, 10 admin); 3 entity identity (`Account`, `Role`, `AuthSession`), 3
entity catalog (`Category`, `Product`, `ProductCategory`); `ProductVariant` bỏ theo spec 008

## Constitution Check

GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.

Đối chiếu `.specify/memory/constitution.md` (Version 1.0.0).

| # | Nguyên tắc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | `FR-011`, `FR-024` (`/admin/*` yêu cầu `ADMIN`), `FR-003`, `FR-013` (không nhận role ngoài `USER`/`ADMIN`); `SC-002`, `SC-003` | **PASS** |
| II | Tiền và hàng nhất quán trong transaction | `FR-001` (register tạo Account + Cart + Wallet trong một transaction), `FR-032`; mảng không đụng ledger hay kho | **PASS** |
| III | Dữ liệu nhạy cảm không lộ | `FR-005`, `FR-006`, `FR-031` (không trả `passwordHash`, refresh-token hash); `SC-007` | **PASS** |
| IV | Schema đổi bằng migration | Mảng chỉ là tài liệu; không đề xuất đổi schema. Nếu xử lý `NEEDS CLARIFICATION` cần đổi schema, phải qua migration mới | **PASS** |
| V | Phân tầng module và helper | Module `identity` và `catalog` giữ controller / dto / entities / enums / services tách bạch; entity nằm trong `src/modules/<module>/entities/` | **PASS** |
| VI | API contract thay đổi có kiểm soát | 28 file hợp đồng đủ 10 mục theo [api-conventions](../000-foundation/contracts/api-conventions.md); `FR-030` | **PASS** |
| VII | Bằng chứng trước khi khẳng định | Spec dẫn nguồn từng FR; điểm bảo vệ admin cuối cùng được ghi là "chưa triển khai" thay vì khẳng định đã làm (`FR-014`) | **PASS** |

**Kết luận Constitution Check**: PASS — không có vi phạm cần ghi vào Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-identity-catalog/
├── plan.md              # File này
├── spec.md              # 6 user story, 32 FR, 8 SC
├── tasks.md             # Task theo user story
└── contracts/
    ├── identity/        # 12 file: POST_register, POST_login, POST_refresh, POST_logout,
    │                    #   POST_logout_all, GET_me, GET/POST_admin_accounts,
    │                    #   GET/PATCH/DELETE_admin_accounts_id, GET_admin_roles
    └── catalog/         # 13 file: GET_categories, GET_products, GET_products_id,
                         #   admin categories (5), admin products (5); 3 file variant đã xóa (spec 008)
```

### Source Code (repository root)

```text
src/modules/
├── identity/
│   ├── identity.module.ts
│   ├── controllers/     # auth.controller.ts (v1/auth), admin-account.controller.ts
│   │                    #   (v1/admin/accounts), admin-role.controller.ts (v1/admin/roles)
│   ├── dto/             # register, login, refresh, logout, create-account,
│   │                    #   update-account, query-account
│   ├── entities/        # account.entity.ts, role.entity.ts, auth-session.entity.ts
│   ├── enums/           # account-status.enum.ts
│   └── services/        # auth.service.ts, account.service.ts, role.service.ts (+ 2 spec)
└── catalog/
    ├── catalog.module.ts
    ├── controllers/     # catalog.controller.ts (v1, public),
    │                    #   admin-catalog.controller.ts (v1/admin)
    ├── dto/             # category, product, query-category, query-product
    ├── entities/        # category, product, product-category
    ├── enums/           # category-status, product-status
    └── services/        # catalog.service.ts, catalog-query.service.ts,
                         #   catalog.service.spec.ts
```

**Structure Decision**: Giữ nguyên cấu trúc modular monolith hiện có. `catalog.service.ts`
dùng `AuditService` của module `system` để ghi `AdminAuditLog`, nên mảng này phụ thuộc hợp
đồng của `003-platform` ở phần audit. Bản gốc `docs/api/identity` và `docs/api/catalog`
được giữ nguyên làm nguồn đối chiếu.

## Complexity Tracking

Không có vi phạm nào. Constitution Check PASS toàn bộ nên bảng này để trống có chủ đích.

## Cập nhật Chặng 1 (15/12/2026 — QĐ 2, `BIZ-UI-01`, `BIZ-UI-02`)

- **Danh mục cố định (`BIZ-UI-01`)**: Hệ thống chỉ dùng đúng 2 danh mục cố định trong `categories` (`san-pham-tiktok` = **Sản phẩm TikTok**, `san-pham-buff-tuong-tac` = **Sản phẩm Buff tương tác**), được đảm bảo qua migration mới (`1796800000000`). Gỡ bỏ `POST/PATCH/DELETE /api/v1/admin/categories` khỏi `AdminCatalogController`; `GET /api/v1/categories` và `GET /api/v1/admin/categories` chỉ trả 2 danh mục cố định này.
- **Lọc `/admin/catalog` (`BIZ-UI-02`)**: `CatalogService.listAdminProducts` lọc bỏ các sản phẩm nội bộ `slug LIKE 'buff-%'` để `/admin/catalog` chỉ quản lý Sản phẩm TikTok. Khi `createProduct` không truyền `categoryIds`, backend tự gắn danh mục `san-pham-tiktok`. Sản phẩm `INACTIVE` bị ẩn hoàn toàn ở mọi API public.
