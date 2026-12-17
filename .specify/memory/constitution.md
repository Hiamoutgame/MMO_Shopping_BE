# MMO Shopping — Hiến pháp dự án

Rút gọn từ `docs/rule/business.md`, `docs/rule/conventions.md`, `docs/rule/schema.md`,
`docs/rule/helper.md` và `docs/api/conventions.md`.

**Version**: 1.0.0 | **Ratified**: 2026-12-05 | **Last Amended**: 2026-12-05

## 1. Mô hình nghiệp vụ cốt lõi

MMO Shopping là **shop hàng số do một chủ shop vận hành** (single-owner shop).

- `ADMIN` là chủ shop: cung cấp hàng/dịch vụ, quản lý kho chung, đơn, thanh toán, hỗ trợ, bảo hành.
- `USER` là khách mua hàng.
- Không có role `SELLER` trong thiết kế đích. API seller trả `410 FEATURE_RETIRED` cho tới khi được gỡ.
- Ba khái niệm hay bị gọi chung phải giữ tách biệt: **mã giảm giá shop**, **mã mời game (dịch vụ Buff tương tác)**,
  **giới thiệu từ Hoàn Phí 247 (cashback referral)**.
- Dịch vụ chính thức dành cho khách: **Bán tài khoản TikTok** và **Buff tương tác**.

## 2. Nguyên tắc cốt lõi

### I. Quyền do backend thực thi

Mọi API vận hành kiểm tra `ADMIN`; mọi API cá nhân kiểm tra phiên và quyền sở hữu dữ liệu.
Tên URL hay tên role không thay thế guard. Sửa localStorage hay gọi API trực tiếp không được vượt quyền.
Admin thử mua qua API cá nhân vẫn dùng giá khách hàng và cùng ràng buộc tiền/kho.

### II. Tiền và hàng phải nhất quán trong transaction

- Wallet, inventory, voucher redemption và warranty replacement dùng DB transaction
  với row lock hoặc atomic conditional update.
- Không gọi HTTP external API bên trong DB transaction; ghi `OutboxEvent` rồi worker xử lý sau commit.
- Tiền giữ dạng decimal string (`numeric(19,4)`) ở DB và TypeScript; không dùng phép tính số thực JS cho nghiệp vụ tiền.
- Checkout/refund/callback giữ cơ chế idempotency; callback lặp trả kết quả đã xử lý, không ghi ledger/giao hàng lần hai.
- Một inventory item không giao cho hai đơn; hàng `SOLD` không quay lại `AVAILABLE`.
- Giữ snapshot giá, sản phẩm và bảo hành tại thời điểm mua.

### III. Dữ liệu nhạy cảm không lộ

API không trả `passwordHash`, hash refresh token, `encryptedPayload` của inventory, tool credentials,
secret diff trong audit, hoặc delivery payload ngoài quyền sở hữu. Payload hàng số và secret được mã hóa khi lưu,
có key version khi cần rotate. Secret phải redacted trong response và audit diff.

### IV. Schema đổi bằng migration, không sửa lịch sử

- `synchronize: false` ở mọi môi trường.
- Mọi thay đổi schema đi qua TypeORM migration mới; không sửa migration đã phát hành.
- Migration phải review thủ công: enum, FK, unique, partial index, check constraint, on delete policy.
- Giữ account ID, ví, ledger, đơn và snapshot khi chuyển role; archive/drop chỉ sau kiểm kê FK, consumer,
  sao lưu, thử khôi phục và đối soát.

### V. Phân tầng module và helper

- Modular monolith, DDD-inspired: entity của module đặt ở `src/modules/<module>/entities/`.
- Quan hệ TypeORM dùng direct import entity file, không dùng barrel `index.ts`.
- Không có vòng import nghiệp vụ; module cấp cao gọi module cấp thấp qua service/port.
- Helper chỉ chứa logic thuần túy, stateless, không chạm DB/repository/request context/external API,
  và không chứa business rule (voucher, checkout, ví, inventory, auth, bảo hành, dispatch).

### VI. API contract thay đổi có kiểm soát

- Base URL `/api/v1`. Envelope `{ success, data, message, errorCode }`.
- List response dùng `items`, `total`, `page`, `pageSize`, `totalPages`.
- UUID là string, datetime ISO 8601, money là decimal string, currency mặc định `VND`.
- `Idempotency-Key` bắt buộc cho checkout, refund, support-code pay/retry và `POST /api/v1/deposits`.
- Mỗi endpoint mới phải có file hợp đồng Markdown đủ 10 mục bắt buộc:
  `Endpoint`, `Mô tả`, `Request`, `Validation`, `Response`, `Ràng buộc nghiệp vụ`, `Idempotency`,
  `Transaction & concurrency`, `Dữ liệu nhạy cảm`, `Audit`.

### VII. Bằng chứng trước khi khẳng định

- Phân biệt rõ: hành vi đã đối chiếu trong mã nguồn, yêu cầu khách đã xác nhận, và quyết định còn mở.
- Không ghi "đã sửa", "đã chạy", "đã bảo đảm" nếu chỉ mới có tài liệu hoặc test chưa chạy.
- Phát biểu về code phải dẫn file/hàm cụ thể.
- Khi review, dẫn mã quy tắc `BIZ-*` liên quan.

## 3. Ràng buộc kỹ thuật bắt buộc

- Stack backend: NestJS + TypeORM + PostgreSQL + TypeScript.
- `npm run build` và `npm run lint` phải pass trước khi giao việc.
- Migration up/down/up trên database test sạch.
- Concurrency test cho wallet debit và inventory reservation.
- Idempotency test cho payment callback, support callback, outbox worker.
- Access-control test: user không xem order/ticket/claim của user khác.
- Secret redaction test: không trả `encryptedCredentials` trong response admin thông thường.
- Frontend giữ cấu trúc thư mục, tái sử dụng component/helper sẵn có, giữ visual style dark SaaS/cyber marketplace,
  không thêm route/thư viện/pattern mới khi chưa cần; chạy `pnpm lint` và `pnpm build` khi đổi source FE.

## 4. Quy trình làm việc

1. Thay đổi phải bám theo spec trong `specs/<domain>/spec.md` và kế hoạch trong `specs/<domain>/plan.md`.
2. Task bám theo `specs/<domain>/tasks.md`; task phải truy được về user story cụ thể.
3. Mọi thay đổi schema cần migration mới kèm kiểm thử up/down/up.
4. Mọi endpoint mới cần file hợp đồng trong `specs/<domain>/contracts/`.
5. Tài liệu lịch sử (`specs/000-foundation/history/`) chỉ để đối chiếu, không sửa ngược nội dung đã phát hành.

## 5. Governance

- Hiến pháp này đè lên mọi thực hành khác trong repo.
- Sửa đổi hiến pháp cần ghi lý do trong `specs/000-foundation/history/` và cập nhật version ở cuối file.
- Constitution Check ở `/speckit-plan` phải pass trước khi bắt đầu nghiên cứu (Phase 0).
- Nếu phải vi phạm, ghi vào mục `Complexity Tracking` của `plan.md` kèm lý do và phương án đơn giản bị loại.
