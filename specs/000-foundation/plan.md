# Implementation Plan: Nền tảng quy ước và mô hình nghiệp vụ MMO Shopping

**Branch**: `000-foundation` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/000-foundation/spec.md`

## Summary

Mảng nền tảng không triển khai hành vi runtime mới. Nó **chuẩn hoá** toàn bộ quy ước và
mô hình nghiệp vụ của MMO Shopping thành bộ hợp đồng tài liệu theo GitHub Spec Kit:

- **Mô hình nghiệp vụ**: shop một chủ shop — `ADMIN` là chủ shop, `USER` là khách, quyền
  do backend thực thi (`BIZ-01..06`).
- **Tính nhất quán tiền và hàng**: checkout/refund/callback chạy trong một DB transaction,
  có idempotency, không bán trùng hàng (`BIZ-10..16`).
- **Hợp đồng API**: base URL `/api/v1`, envelope `{ success, data, message, errorCode }`,
  10 mục bắt buộc cho mỗi file endpoint, và script kiểm tra hợp đồng.
- **Lược đồ dữ liệu**: mọi thay đổi schema qua migration TypeORM mới, `synchronize: false`,
  giữ dữ liệu lịch sử khi chuyển role.
- **Bảo mật dữ liệu nhạy cảm**: payload hàng số và credentials mã hoá, redact trong
  response, log và audit.
- **Phân tầng kỹ thuật**: modular monolith DDD-inspired, helper chỉ chứa logic thuần tuý,
  và ranh giới FE/BE rõ ràng.

Kỹ thuật: tài liệu Markdown theo template Spec Kit, mọi hợp đồng dùng chung nằm trong
`specs/000-foundation/contracts/`, mọi endpoint contract của từng mảng nghiệp vụ nằm
trong `specs/<domain>/contracts/<module>/`. Bản gốc trong `docs/` được giữ nguyên làm
nguồn đối chiếu.

## Technical Context

**Language/Version**: TypeScript (NestJS 11, Node.js), Markdown cho tài liệu

**Primary Dependencies**: NestJS 11 (`@nestjs/common`, `@nestjs/core`, `@nestjs/config`,
`@nestjs/jwt`, `@nestjs/swagger`, `@nestjs/typeorm`), TypeORM 11, `class-validator`,
`class-transformer`, `bcryptjs`; frontend dùng React 19, Vite 8, TypeScript 6,
React Router DOM 7, Tailwind CSS 4, Zustand 5, Axios, Zod

**Storage**: PostgreSQL (TypeORM code-first; `numeric(19,4)` cho tiền, `timestamptz` cho
timestamp, `uuid` cho primary key, `jsonb` chỉ cho metadata linh hoạt)

**Testing**: Jest qua `npm run test` (`npm run test:cov` cho coverage); `npm run build` và
`npm run lint` bắt buộc trước khi giao; frontend dùng `pnpm lint` và `pnpm build`

**Target Platform**: Linux server cho backend NestJS; frontend là web app React build bằng
Vite

**Project Type**: web-service (backend modular monolith) + web app frontend

**Performance Goals**: không đặt con số tuyệt đối trong tài liệu gốc; ràng buộc hành vi
được đặt bằng tính đúng đắn (transaction, idempotency, concurrency) thay vì ngưỡng độ
trễ. **NEEDS CLARIFICATION** nếu các mảng nghiệp vụ sau cần đặt ngưỡng cụ thể.

**Constraints**: `synchronize: false` ở mọi môi trường; không gọi HTTP external API bên
trong DB transaction; không thêm route/thư viện/pattern frontend mới khi chưa cần; giữ
visual style dark SaaS/cyber marketplace; tiền là decimal string, không dùng phép tính số
thực JS cho nghiệp vụ tiền

**Scale/Scope**: 20 module backend trong source (`identity`, `catalog`, `inventory`,
`shopping`, `commerce`, `finance`, `integration`, `automation`, `support`, `system`,
`cashback`, `buff-tuong-tac`, `coupons`, `packages`, `pricing`, `purchase`, `seasons`,
`analytics`, `sellers`, `pricing`); 31 user story V1 (`US-USR-01..19`, `US-ADM-01..12`);
10 module API trong mục lục hợp đồng; 9 file migration trong
`src/database/migrations/`

## Constitution Check

GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.

Đối chiếu `.specify/memory/constitution.md` (Version 1.0.0, ratified 2026-12-05).

| # | Nguyên tắc trong Hiến pháp | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| I | Quyền do backend thực thi | `FR-019` (`BIZ-20`), `FR-005` (`BIZ-05`), `FR-006` (`BIZ-06`); US1 xác định guard thực thi cho từng API và admin mua bằng API cá nhân vẫn bị tính giá khách | **PASS** |
| II | Tiền và hàng nhất quán trong transaction | `FR-011` (`BIZ-11`), `FR-014` (`BIZ-14`), `FR-015` (`BIZ-15`), `FR-031` (row lock / atomic update, `OutboxEvent`), `FR-010` (`BIZ-10`), `FR-012` (`BIZ-12`) | **PASS** |
| III | Dữ liệu nhạy cảm không lộ | `FR-009` (`BIZ-09`), `FR-032` (redaction), `FR-016` (hoàn tiền qua ledger); US5 mã hoá payload và credentials, có key version | **PASS** |
| IV | Schema đổi bằng migration, không sửa lịch sử | `FR-021` (`BIZ-22`), `FR-022` (`BIZ-23`), `FR-023` (`BIZ-24`); US4 yêu cầu migration mới, `synchronize: false`, review thủ công enum/FK/unique/partial index/check constraint/on delete policy | **PASS** |
| V | Phân tầng module và helper | `FR-034` (entity trong `src/modules/<module>/entities/`, direct import, không vòng import), `FR-038`/`FR-039` (helper thuần tuý, stateless, không business rule) | **PASS** |
| VI | API contract thay đổi có kiểm soát | `FR-027` (base URL, envelope, pagination), `FR-028` (kiểu dữ liệu), `FR-029` (error code), `FR-030` (`Idempotency-Key` bắt buộc), `FR-033` (10 mục bắt buộc); script kiểm tra ở `contracts/check-api-docs.mjs` | **PASS** |
| VII | Bằng chứng trước khi khẳng định | `FR-025`/`FR-026` (`BIZ-26`, `BIZ-28`), `SC-013`; mọi FR trong spec.md dẫn về mã `BIZ-*` hoặc mục cụ thể trong file quy ước; các mục trạng thái trong bản copy giữ nguyên câu chữ của bản gốc | **PASS** |

### Ràng buộc kỹ thuật bắt buộc (mục 3 Hiến pháp)

| # | Ràng buộc | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| R1 | Stack NestJS + TypeORM + PostgreSQL + TypeScript | Technical Context ở trên; `docs/structure/BE.md` | **PASS** |
| R2 | `npm run build` và `npm run lint` phải pass | `FR-044`, `SC-012`; `package.json` có cả hai script | **PASS** |
| R3 | Migration up/down/up trên database test sạch | `FR-044`, `SC-007`; task kiểm thử tương ứng trong `tasks.md` | **PASS** |
| R4 | Concurrency test cho wallet debit và inventory reservation | `FR-044`, `SC-003` | **PASS** |
| R5 | Idempotency test cho payment callback, support callback, outbox worker | `FR-015`, `FR-030`, `FR-044`, `SC-002` | **PASS** |
| R6 | Access-control test: user không xem order/ticket/claim của user khác | `FR-005`, `FR-019`, `FR-044`, `SC-006` | **PASS** |
| R7 | Secret redaction test: không trả `encryptedCredentials` | `FR-032`, `FR-044`, `SC-005` | **PASS** |
| R8 | Frontend giữ cấu trúc, tái sử dụng, giữ visual style, chạy `pnpm lint`/`pnpm build` | `FR-040`, `FR-041`, `FR-042`, `FR-043`, `SC-011`, `SC-012` | **PASS** |

### Quy trình làm việc (mục 4 Hiến pháp)

| # | Quy trình | Đối chiếu | Kết quả |
| :-- | :-- | :-- | :-- |
| W1 | Thay đổi bám spec trong `specs/<domain>/spec.md` và plan trong `specs/<domain>/plan.md` | Mảng nền tảng cung cấp `specs/000-foundation/spec.md` và `plan.md` làm nền cho các mảng `001`–`004` | **PASS** |
| W2 | Task bám `tasks.md` và truy được về user story cụ thể | `tasks.md` nhóm theo US1–US7 với nhãn `[US1]`…`[US7]` | **PASS** |
| W3 | Thay đổi schema cần migration mới kèm kiểm thử up/down/up | `FR-021`, `FR-044`, US4 | **PASS** |
| W4 | Endpoint mới cần file hợp đồng trong `specs/<domain>/contracts/` | `FR-033`; `contracts/api-index.md` trỏ tới đúng thư mục contract của từng mảng | **PASS** |
| W5 | Tài liệu lịch sử trong `specs/000-foundation/history/` chỉ để đối chiếu, không sửa ngược | `history/research-reasoning-tutor.md` được copy nguyên văn kèm dòng provenance | **PASS** |

### Governance (mục 5 Hiến pháp)

| # | Điều khoản | Kết quả |
| :-- | :-- | :-- |
| G1 | Hiến pháp đè lên mọi thực hành khác | Đặc tả và task của mảng nền tảng không thay đổi thực hành nào trong source; chỉ ghi nhận và đo lường | **PASS** |
| G2 | Sửa hiến pháp cần ghi lý do trong `specs/000-foundation/history/` và cập nhật version | Mảng nền tảng không sửa hiến pháp; không có thay đổi nào cần ghi lý do | **PASS (không áp dụng)** |
| G3 | Constitution Check ở `/speckit-plan` phải pass trước Phase 0 | Bảng đối chiếu ở trên không có vi phạm | **PASS** |
| G4 | Nếu phải vi phạm, ghi vào Complexity Tracking kèm lý do | Không có vi phạm | **PASS (không áp dụng)** |

**Kết luận Constitution Check**: PASS — không có vi phạm nào cần ghi vào Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/000-foundation/
├── plan.md              # File này
├── spec.md              # Đặc tả nền tảng: 7 user story, 44 FR, 15 SC
├── tasks.md             # Task theo user story
├── contracts/           # Quy ước và hợp đồng dùng chung cho mọi mảng
│   ├── rule-business.md        # docs/rule/business.md      (BIZ-01..29)
│   ├── rule-conventions.md     # docs/rule/conventions.md   (quy ước frontend)
│   ├── rule-schema.md          # docs/rule/schema.md        (schema & entity)
│   ├── rule-helper.md          # docs/rule/helper.md        (ranh giới helper)
│   ├── structure-be.md         # docs/structure/BE.md       (kiến trúc backend)
│   ├── structure-fe.md         # docs/structure/FE.md       (kiến trúc frontend)
│   ├── user-story.md           # docs/database/userStory.md (US-USR-01..19, US-ADM-01..12)
│   ├── entities.md             # docs/database/entities.md  (entity, enum, constraint)
│   ├── api-conventions.md      # docs/api/conventions.md    (envelope, error code, idempotency)
│   ├── api-index.md            # docs/api/README            (mục lục endpoint)
│   └── check-api-docs.mjs      # docs/api/check_api_docs.mjs (script kiểm tra hợp đồng)
└── history/
    └── research-reasoning-tutor.md   # ../research-reasoning-tutor.md (copy vào để giữ link)
```

### Source Code (repository root)

```text
MMO_Shopping_BE/
├── src/
│   ├── main.ts                     # Điểm khởi động NestJS, base URL /api/v1
│   ├── app.module.ts               # Nạp toàn bộ module
│   ├── common/
│   │   ├── base/                   # uuid.entity.ts, auditable.entity.ts, soft-deletable.entity.ts
│   │   ├── auth/                   # account-role.ts
│   │   ├── crypto/                 # crypto.service.ts (mã hoá payload/credentials)
│   │   ├── decorators/             # current-user.decorator.ts, roles.decorator.ts
│   │   ├── dto/                    # buff-tuong-tac.dto.ts, pagination-query.dto.ts
│   │   ├── filters/                # all-exceptions.filter.ts, api-exception.filter.ts
│   │   ├── guards/                 # jwt-auth.guard.ts, optional-jwt-auth.guard.ts, roles.guard.ts
│   │   ├── interceptors/           # logging.interceptor.ts
│   │   └── utils/                  # money.ts, redact.ts, slug.ts, stable-stringify.ts, api-response.ts
│   ├── config/                     # database.config.ts, env.validation.ts, sepay.config.ts
│   ├── database/
│   │   ├── data-source.ts          # DataSource TypeORM, synchronize: false
│   │   ├── database.module.ts
│   │   ├── migrations/             # 9 migration đã phát hành (1787639706841..1792000000000)
│   │   └── seeds/                  # seed.module.ts, run-seed.ts, buff-tuong-tac-seed.service.ts
│   └── modules/
│       ├── identity/               # Role, Account, AuthSession; auth + admin account/role controller
│       ├── catalog/                # Category, Product, ProductVariant; catalog + admin catalog controller
│       ├── inventory/              # InventoryItem; admin inventory controller
│       ├── shopping/               # Cart, CartItem, Favorite, ProductView
│       ├── commerce/               # Voucher, Order, OrderItem; checkout, order, voucher
│       ├── finance/                # Wallet, PaymentTransaction, WalletTransaction; deposit + SePay
│       ├── integration/            # IntegrationEndpoint; endpoint tools, credentials mã hoá
│       ├── automation/             # SupportCodeRequest, SupportDispatch
│       ├── support/                # SupportTicket, SupportMessage, WarrantyClaim
│       ├── system/                 # OutboxEvent, SystemSetting, AdminAuditLog, IdempotencyRecord
│       ├── cashback/               # CashbackConnection — façade Hoàn Phí 247
│       ├── buff-tuong-tac/         # BuffCampaign, BuffParticipant — route /api/v1/campaigns
│       ├── coupons/                # Coupon, CouponUsage (mở rộng ngoài tài liệu V1)
│       ├── packages/               # Package, PackageProduct (mở rộng ngoài tài liệu V1)
│       ├── pricing/                # PriceRule, PriceTier, PriceHistory (mở rộng ngoài tài liệu V1)
│       ├── purchase/               # PurchaseBatch, CostTier (mở rộng ngoài tài liệu V1)
│       ├── seasons/                # Season (mở rộng ngoài tài liệu V1)
│       ├── analytics/              # ProfitRecord (mở rộng ngoài tài liệu V1)
│       └── sellers/                # SellerProfile, SellerReferralCode, ReferralClick — lịch sử, đã tạm ngừng
├── docs/                           # Bản gốc, giữ nguyên để đối chiếu
│   ├── rule/                       # business.md, conventions.md, schema.md, helper.md
│   ├── structure/                  # BE.md, FE.md
│   ├── database/                   # userStory.md, entities.md
│   ├── api/                        # README, conventions.md, check_api_docs.mjs, <module>/*.md
│   ├── business/ plan/ changes/ research/ note/ bugs/
├── scripts/
│   ├── check-specs-links.mjs       # Kiểm tra link Markdown trong specs/
│   ├── check-db-connection.js
│   ├── seed-admin.js
│   └── seed-roles.js
├── .specify/
│   ├── memory/constitution.md      # Hiến pháp dự án (Version 1.0.0)
│   └── templates/                  # spec-template.md, plan-template.md, tasks-template.md
└── specs/
    ├── README.md
    ├── 000-foundation/             # Mảng này
    ├── 001-identity-catalog/       # contracts/identity, contracts/catalog
    ├── 002-shopping-commerce-finance/  # contracts/shopping, commerce, finance, inventory
    ├── 003-platform/               # contracts/integration, automation, support, system
    └── 004-single-owner-shop/      # contracts/business, history/
```

**Structure Decision**: Giữ nguyên cấu trúc modular monolith hiện có của repo BE
(`src/common`, `src/config`, `src/database`, `src/modules`) — không tạo thư mục mới ở
phía source vì mảng nền tảng chỉ là lớp tài liệu. Cây tài liệu mới nằm song song với
`docs/` trong `specs/<domain>/`, với `specs/000-foundation/contracts/` làm nơi chứa mọi
hợp đồng dùng chung và `specs/<domain>/contracts/<module>/` làm nơi chứa hợp đồng
endpoint riêng của từng mảng. Frontend là repo riêng (`MMO_Shopping_FE/`) nên không nằm
trong cây source của repo này.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Không có vi phạm nào. Constitution Check PASS toàn bộ (mục 1–5 Hiến pháp), nên bảng này
để trống có chủ đích.

