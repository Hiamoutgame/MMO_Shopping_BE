# Tasks triển khai Partner API V1 (Chặng 4 — QĐ 4)

Xem [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md) và [contracts/README.md](contracts/README.md).

## Phase 1 · Migration, Bảo mật & Entities (BE)

- [X] T001 [US1, US2, US3] Tạo migration mới `src/database/migrations/1796800200000-CreatePartnerApiV1.ts` (`partner_accesses`, `partner_api_keys`, `partner_request_logs`, cột `orders.partner_api_key_id` & `orders.partner_reference` + index/unique) và kiểm chứng `up/down/up` trên `NODE_ENV=test` (Hiến pháp IV). _(Done: migration revert -> run PASS trên `NODE_ENV=test`)_
- [X] T002 [P] [US4] Cập nhật `src/common/utils/redact.ts` (thêm `x-api-key`, `keyHash`, `plainKey`, `rawKey`), `src/common/swagger/swagger-tags.ts` (`PARTNER`, `ADMIN_PARTNER`) và `src/main.ts` (`addApiKey` cho `X-API-Key`). _(Done: `redact.ts`, `swagger-tags.ts`, `main.ts`)_
- [X] T003 [P] [US1, US2, US3] Tạo enum `PartnerScope` (`products:read`, `inventory:read`, `orders:read`, `orders:write`), entities `PartnerAccess`, `PartnerApiKey`, `PartnerRequestLog` (`src/modules/partner/entities/`) và cập nhật `Order` (`partnerApiKeyId`, `partnerReference`), import trực tiếp không barrel re-export (Hiến pháp V). _(Done: direct entity imports)_
- [X] T004 [US3] Bổ sung `InventoryService.reserveAndSellSpecificItem(manager, inventoryItemId, orderItemId)` với khóa `pessimistic_write` trong `src/modules/inventory/services/inventory.service.ts`. _(Done: `reserveAndSellSpecificItem`)_

## Phase 2 · Admin Partner Access & User Key Lifecycle (BE)

- [X] T005 [US1] Triển khai `PartnerAccessService` và `AdminPartnerController` (`/v1/admin/partners`: danh sách đối tác, bật/tắt & cấp scope `PUT /:accountId/access` ghi `AdminAuditLog`, danh sách key, thu hồi key admin ghi `AdminAuditLog`, nhật ký request, báo cáo đơn/tiền đối tác không retail sync). _(Done: `partner-access.service.ts`, `admin-partner.controller.ts`)_
- [X] T006 [US2] Triển khai `PartnerApiKeyService` và `MePartnerController` (`/v1/me/partner/access`, `PATCH /v1/me/partner/ip-whitelist`, `GET/POST/DELETE /v1/me/api-keys`, `POST /v1/me/api-keys/:id/rotate`, `GET /v1/me/partner/orders`, `GET /v1/me/partner/logs`) trả secret đúng 1 lần với `Cache-Control: no-store`. _(Done: `partner-api-key.service.ts`, `me-partner.controller.ts`)_

## Phase 3 · Partner API V1, Guard, Rate Limit, Logs & OpenAPI (BE)

- [X] T007 [US3, US4] Triển khai `ip-match.util.ts`, `PartnerRateLimitService` (Redis + fallback bộ nhớ, trả `429 RATE_LIMITED` + `Retry-After`), `PartnerApiKeyGuard` + `@RequirePartnerScope`, `PartnerRequestLogInterceptor` (không log key/header/body/payload). _(Done: guard/rate-limit/interceptor)_
- [X] T008 [US3, US4] Triển khai `PartnerCommerceService`, `buildPartnerOpenApiSpec()`, và `PartnerApiController` (`/v1/partner/products`, `/inventory`, `POST /orders` ACID + `Idempotency-Key` + giá shop + `FinanceService.debit`, `GET /orders`, `GET /orders/:id`, `GET /orders/:id/delivery`, `GET /docs`) và đăng ký `PartnerModule` trong `src/app.module.ts`. _(Done: `partner-commerce.service.ts`, `partner-openapi.util.ts`, `partner-api.controller.ts`, `partner.module.ts`)_
- [X] T009 [P] [US1, US2, US3, US4] Viết unit test đầy đủ trong `src/modules/partner/services/partner.service.spec.ts` (Admin grant/revoke, user chưa cấp quyền bị chặn, hash + create/rotate/expire, guard IP/scope/rate-limit, checkout transaction + idempotency replay + khóa kho + giá shop, delivery block khi refund, request log không lộ secret, OpenAPI `/docs`), pass `npm run build`, `npm run lint`, `npm test`. _(Done: build/lint/test PASS)_

## Phase 4 · Frontend Admin Integrations & User Partner Portal (FE)

- [X] T010 [P] [US1, US2] Cập nhật `MMO_Shopping_FE/src/common/const/apiPath.ts`, tạo `src/common/models/partner.ts`, `src/common/apis/partnerApi.ts` và bổ sung `adminPartnerApi` trong `src/common/apis/adminApi.ts`. _(Done: `apiPath.ts`, `partner.ts`, `partnerApi.ts`, `adminApi.ts`)_
- [X] T011 [US1] Thiết kế lại `MMO_Shopping_FE/src/pages/admin/AdminIntegrationsPage.tsx` theo `BIZ-UI-08` & QĐ 4 với 4 tab (`Đối tác & Quyền`, `API Keys`, `Nhật ký Request`, `Báo cáo doanh thu`), `loading -> error -> empty -> data`, `<ShortId />`, `ConfirmDialog`. _(Done: `AdminIntegrationsPage.tsx`)_
- [X] T012 [US2] Tạo `MMO_Shopping_FE/src/pages/PartnerApiPage.tsx` (`/account/api`), thêm route được bảo vệ `RequireAuth` trong `routes/index.tsx` & `lazyComponents.ts` + `const/app.ts`, gắn thẻ điều hướng trong `AccountPage.tsx` (không sửa `Header.tsx`). _(Done: `PartnerApiPage.tsx`, routing, `AccountPage.tsx`)_
- [X] T013 [P] [US1, US2] Cập nhật `MMO_Shopping_FE/docs/admin-api-mapping.md` và kiểm chứng `pnpm lint` + `pnpm build` (exit 0). _(Done: `admin-api-mapping.md`, `pnpm lint`/`build` PASS)_

## Phase 5 · Nghiệm thu toàn bộ 4 chặng

- [X] T014 [US1, US2, US3, US4] Kiểm chứng trực tiếp toàn hệ thống: BE `npm run build`, `npm run lint`, `npm test`; DB test `NODE_ENV=test` revert 3 migration mới (`1796800200000`, `1796800100000`, `1796800000000`) rồi chạy `migration:run` lại; FE `pnpm lint` & `pnpm build`; `node scripts/check-specs-links.mjs` (0 link gãy mới). _(Done: BE build/lint/test PASS [49 passed, 3 skipped, 355 tests passed], 3x revert + migration:run PASS trên NODE_ENV=test, FE lint/build PASS [13.78s], check-specs-links 195 files/1011 links/0 lỗi mới)_
