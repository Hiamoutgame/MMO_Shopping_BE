# GET /api/v1/partner/docs

Xem [quy ước chung](README.md).

## Endpoint

`GET /api/v1/partner/docs`

## Mô tả

Cung cấp đặc tả OpenAPI 3.0.3 chuẩn JSON cho toàn bộ Partner API V1 (`/api/v1/partner/...`) để đối tác và Portal `/account/api` đọc/tải trực tiếp từ backend.

## Request

Public endpoint (không yêu cầu `X-API-Key` hay JWT). Không tham số.

## Validation

Không có input.

## Response

`200` `createApiResponse({ openapi: "3.0.3", info, servers, components: { securitySchemes: { PartnerApiKeyAuth: { type: "apiKey", in: "header", name: "X-API-Key" } }, schemas }, paths })`.

## Ràng buộc nghiệp vụ

Schema trong tài liệu phải khớp 100% với đường dẫn thực tế (`/api/v1/partner/products`, `/inventory`, `/orders`, `/orders/{id}`, `/orders/{id}/delivery`, `/docs`), 4 scope chuẩn (`products:read`, `inventory:read`, `orders:read`, `orders:write`) và mã lỗi thực tế.

## Idempotency

Read-only, dữ liệu tĩnh sinh từ mã nguồn backend.

## Transaction & concurrency

Không truy vấn DB, không phụ thuộc state ngoài.

## Dữ liệu nhạy cảm

Không chứa bất kỳ thông tin bí mật, key mẫu thật hay credentials nội bộ nào.

## Audit

Không ghi `partner_request_logs` để tránh nhiễu log đối tác.
