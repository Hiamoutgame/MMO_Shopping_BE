# Feature Specification: Nền tảng quy ước và mô hình nghiệp vụ MMO Shopping

**Feature Branch**: `000-foundation`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Nền tảng quy ước và mô hình nghiệp vụ của MMO Shopping — chuẩn hoá quy tắc nghiệp vụ, quy ước kỹ thuật, kiến trúc BE/FE, mô hình dữ liệu và hợp đồng API nền cho toàn bộ các mảng nghiệp vụ còn lại."

## User Scenarios & Testing *(mandatory)*

<!--
  Đặc tả nền tảng: đây KHÔNG phải một tính năng chạy được, mà là bộ quy ước và mô hình
  nghiệp vụ mà mọi mảng nghiệp vụ khác (identity/catalog, shopping/commerce/finance,
  platform) dựa vào. Mỗi user story dưới đây là một nhóm quy tắc có thể rà soát
  và kiểm thử độc lập.
-->

### User Story 1 - Mô hình một chủ shop và quyền ADMIN/USER (Priority: P1)

Là người triển khai backend hoặc frontend, tôi cần một mô hình quyền và mô hình chủ
thể bán hàng duy nhất để mọi thay đổi sau này đều bám cùng một định nghĩa. Shop chỉ có
một chủ bán hàng (`ADMIN`); khách mua dùng `USER`. Không tồn tại vai seller độc lập, và
quyền luôn do backend thực thi chứ không phải do tên route hay tên role trên UI.

Nguồn: [BIZ-01](contracts/rule-business.md), [BIZ-02](contracts/rule-business.md),
[BIZ-03](contracts/rule-business.md), [BIZ-04](contracts/rule-business.md),
[BIZ-05](contracts/rule-business.md), [BIZ-06](contracts/rule-business.md),
[US-USR-01..04 và US-ADM-03](contracts/user-story.md),
[Mô hình quyền của shop](contracts/api-conventions.md).

**Why this priority**: Nếu không chốt được mô hình chủ thể và quyền trước, mọi thay đổi
về catalog, kho, đơn, ví và hỗ trợ đều phải làm lại. Đây là nền của mọi user story còn lại.

**Independent Test**: Rà soát độc lập các controller/service có guard role trong
`src/modules/identity/`, `src/modules/catalog/`, `src/modules/inventory/` và
`src/modules/commerce/`; kiểm tra đăng ký công khai không thể chọn role, tài khoản seller
cũ không tự lên admin, và admin gọi API cá nhân vẫn bị tính giá và ràng buộc tiền/kho
như khách. Kết quả là một danh sách quyết định PASS/FAIL theo mã `BIZ-01..06`.

**Acceptance Scenarios**:

1. **Given** một tài khoản đăng ký công khai không truyền role, **When** gọi
   `POST /api/v1/auth/register`, **Then** tài khoản được tạo với role `USER` và có cart
   cùng ví VND mặc định (`US-USR-01`).
2. **Given** một request đăng ký cố truyền role `SELLER` hoặc chuỗi role không có trong
   danh sách hỗ trợ, **When** request tới controller, **Then** request bị từ chối theo hợp
   đồng đích (`BIZ-03`).
3. **Given** một tài khoản seller cũ và một tài khoản admin đang hoạt động, **When** admin
   thực hiện thao tác khóa, xoá hoặc hạ quyền, **Then** tài khoản seller cũ không bị tự
   nâng thành admin và admin hoạt động cuối cùng không bị mất (`BIZ-04`).
4. **Given** một phiên `ADMIN` đã đăng nhập, **When** gọi một API cá nhân (ví dụ thêm
   item vào giỏ hoặc checkout), **Then** request vẫn bị giới hạn bởi quyền sở hữu dữ liệu
   và giá khách hàng, không có giảm giá hay miễn thanh toán nào được tự động áp dụng
   (`BIZ-06`).
5. **Given** một người dùng đã đăng nhập, **When** sửa `localStorage` hoặc gọi thẳng API
   admin không kèm token hợp lệ, **Then** guard từ chối và không có dữ liệu quản trị nào
   bị trả về (`BIZ-05`).

---

### User Story 2 - Tiền và hàng nhất quán trong một transaction (Priority: P1)

Là người triển khai luồng mua hàng và nạp tiền, tôi cần mọi thay đổi về tiền (ví, ledger)
và hàng (inventory) diễn ra trong một transaction DB, có khóa hoặc cập nhật có điều kiện,
để không bao giờ xảy ra trường hợp trừ tiền dở dang, bán trùng hàng hoặc cộng tiền hai lần.

Nguồn: [BIZ-10](contracts/rule-business.md), [BIZ-11](contracts/rule-business.md),
[BIZ-12](contracts/rule-business.md), [BIZ-14](contracts/rule-business.md),
[BIZ-15](contracts/rule-business.md), [BIZ-16](contracts/rule-business.md),
[Constraint & Transaction](contracts/rule-schema.md),
[Idempotency & concurrency](contracts/api-conventions.md),
[Luồng checkout](contracts/entities.md).

**Why this priority**: Đây là rủi ro mất tiền và mất hàng thật. Quy tắc này phải có trước
khi bất kỳ endpoint checkout, refund hay callback nào được viết.

**Independent Test**: Chạy concurrency test cho wallet debit và inventory reservation,
idempotency test cho payment callback và outbox worker trên database test sạch
(`docs/structure/BE.md` mục 7). Kết quả là bằng chứng rằng hai request đồng thời không
ghi ledger trùng và một inventory item không thuộc hai đơn.

**Acceptance Scenarios**:

1. **Given** một giỏ hàng hợp lệ và ví đủ số dư, **When** gọi `POST /api/v1/checkout`
   với `Idempotency-Key`, **Then** backend xác thực giỏ, tính tiền ở backend, ghi
   `Order`/`OrderItem`/`WalletTransaction`/giữ kho trong cùng một transaction; nếu hết
   hàng hoặc thiếu tiền thì mọi thay đổi liên quan cùng hủy (`BIZ-11`).
2. **Given** một `Idempotency-Key` đã được xử lý thành công, **When** gửi lại đúng yêu cầu
   đó, **Then** hệ thống trả kết quả đã xử lý trước đó và không ghi tiền hoặc giao hàng
   lần hai (`BIZ-15`).
3. **Given** một callback thanh toán lặp lại, **When** callback tới lần hai, **Then** số dư
   ví không bị cộng thêm và ledger không có dòng debit/credit trùng (`BIZ-15`).
4. **Given** hai khách cùng thời điểm mua một inventory item, **When** cả hai checkout,
   **Then** chỉ một đơn thành công, item chuyển sang `RESERVED`/`SOLD` và không quay lại
   `AVAILABLE` sau khi đã `SOLD` (`BIZ-10`).
5. **Given** một thay đổi catalog hoặc bỏ seller sau khi đơn đã tạo, **When** đọc lại lịch
   sử đơn, **Then** giá, sản phẩm và bảo hành vẫn là snapshot tại thời điểm mua (`BIZ-12`).
6. **Given** một số tiền cần xử lý, **When** tính toán ở tầng nghiệp vụ, **Then** tiền được
   giữ dạng decimal string và tính bằng công cụ tiền hiện có, không dùng phép tính số thực
   JS (`BIZ-14`).

---

### User Story 3 - Hợp đồng API, envelope và idempotency (Priority: P2)

Là người xây hợp đồng endpoint, tôi cần một bộ quy ước API thống nhất để client và
backend nói chuyện cùng một ngôn ngữ: base URL, envelope, kiểu dữ liệu, error code,
quy tắc idempotency và 10 mục bắt buộc của mỗi file hợp đồng. Mọi endpoint mới phải
đủ 10 mục đó, và mọi endpoint tiền/hàng phải yêu cầu `Idempotency-Key`.

Nguồn: [API V1 Conventions](contracts/api-conventions.md),
[Mục lục API](contracts/api-index.md),
[Checklist kiểm tra tĩnh](contracts/api-index.md),
[Script kiểm tra hợp đồng](contracts/check-api-docs.mjs).

**Why this priority**: Hợp đồng API là hợp đồng giữa FE và BE. Nếu chốt sau khi đã viết
endpoint thì mọi endpoint phải sửa lại, nên đặt P2 — sau nền tảng quyền và tiền/hàng.

**Independent Test**: Chạy `node specs/000-foundation/contracts/check-api-docs.mjs` trên
tập hợp endpoint của một mảng nghiệp vụ và xác nhận mọi file đủ 10 mục bắt buộc, tên
file đúng pattern, không có endpoint rating/review, và README không còn link gãy.

**Acceptance Scenarios**:

1. **Given** một endpoint mới, **When** viết file hợp đồng, **Then** file có đủ 10 mục
   bắt buộc: Endpoint, Mô tả, Request, Validation, Response, Ràng buộc nghiệp vụ,
   Idempotency, Transaction & concurrency, Dữ liệu nhạy cảm, Audit.
2. **Given** một endpoint trả danh sách, **When** trả kết quả, **Then** body dùng envelope
   `{ success, data, message, errorCode }` và `data` chứa `items`, `total`, `page`,
   `pageSize`, `totalPages`.
3. **Given** một endpoint lỗi, **When** trả kết quả, **Then** `success` là `false`,
   `data` là `null` và `errorCode` thuộc danh sách error code chuẩn.
4. **Given** một endpoint checkout, refund, support-code pay/retry hoặc
   `POST /api/v1/deposits`, **When** gọi endpoint, **Then** header `Idempotency-Key` là
   bắt buộc và thiếu nó thì request bị từ chối.
5. **Given** một callback payment hoặc tool, **When** callback tới, **Then** không dùng
   JWT mà phải verify HMAC-SHA256 signature, timestamp và raw request body.
6. **Given** một dữ liệu tiền hoặc thời gian, **When** biểu diễn trong API, **Then**
   tiền là decimal string, UUID là string, datetime là ISO 8601, currency mặc định `VND`.

---

### User Story 4 - Schema đổi bằng migration, không sửa lịch sử (Priority: P2)

Là người thay đổi lược đồ dữ liệu, tôi cần mọi thay đổi schema đi qua một migration
TypeORM mới, không sửa migration đã phát hành, không bật `synchronize`, và giữ nguyên
dữ liệu ví/ledger/đơn/snapshot khi chuyển role. Đây là nền để các mảng nghiệp vụ khác
thêm entity mà không phá dữ liệu lịch sử.

Nguồn: [BIZ-22](contracts/rule-business.md), [BIZ-23](contracts/rule-business.md),
[BIZ-24](contracts/rule-business.md), [BIZ-25](contracts/rule-business.md),
[Migration](contracts/rule-schema.md), [Quy ước chung](contracts/entities.md),
[Ràng buộc quan trọng](contracts/entities.md).

**Why this priority**: Migration sai làm hỏng dữ liệu tiền và đơn hàng — không thể
rollback dễ dàng. Đặt P2 vì cần sau nền tảng quyền nhưng trước khi mở rộng entity.

**Independent Test**: Chạy migration up/down/up trên database test sạch (`npm run typeorm
-- migration:run` và `migration:revert`) và đối chiếu danh sách cột trong
`src/database/migrations/` với entity hiện tại. Kết quả là bằng chứng schema còn nhất quán.

**Acceptance Scenarios**:

1. **Given** một thay đổi cấu trúc bảng, **When** triển khai, **Then** có migration mới
   trong `src/database/migrations/` và các migration đã phát hành không bị sửa.
2. **Given** môi trường bất kỳ, **When** khởi động ứng dụng, **Then** `synchronize` bằng
   `false` và TypeORM không tự xoá cấu trúc bảng.
3. **Given** một migration có enum, FK, unique, partial index, check constraint hoặc on
   delete policy, **When** review, **Then** migration được review thủ công theo danh sách
   đó.
4. **Given** một tài khoản cần chuyển role seller, **When** thực hiện, **Then** account ID,
   ví, ledger, đơn và snapshot được giữ nguyên; archive/drop chỉ sau kiểm kê FK, consumer,
   sao lưu, thử khôi phục và đối soát.
5. **Given** một tài khoản vừa đổi role, **When** người dùng còn dùng token cũ, **Then**
   hệ thống không mặc định token cũ tự cập nhật; quyết định về session được xem lại và
   ghi rõ.

---

### User Story 5 - Dữ liệu nhạy cảm không lộ ra ngoài (Priority: P2)

Là người vận hành shop, tôi cần payload hàng số, thông tin đăng nhập, credentials của
tool và secret trong audit không bao giờ bị trả ra ngoài quyền sở hữu. Dữ liệu nhạy cảm
được mã hoá khi lưu, có key version để rotate, và phải bị redact trong response lẫn
log/audit.

Nguồn: [BIZ-09](contracts/rule-business.md), [BIZ-13](contracts/rule-business.md),
[Dữ liệu nhạy cảm không lộ](contracts/rule-business.md),
[Redaction](contracts/api-conventions.md),
[Payload nhạy cảm phải mã hóa](contracts/rule-schema.md),
[Secrets](contracts/entities.md).

**Why this priority**: Rò rỉ payload hàng số hoặc credentials làm hỏng uy tín shop và có
thể mất tiền thật. Đặt P2 cùng nhóm với hợp đồng API vì cả hai quyết định shape của
response.

**Independent Test**: Chạy secret redaction test (không trả `encryptedCredentials` trong
response admin thông thường) và rà log/audit metadata không chứa payload, token,
mật khẩu hay secret (`docs/structure/BE.md` mục 7).

**Acceptance Scenarios**:

1. **Given** một inventory item có payload mã hoá, **When** admin xem list hoặc detail
   inventory, **Then** payload không xuất hiện trong response (`BIZ-09`).
2. **Given** một tài khoản có `passwordHash` và refresh token hash, **When** bất kỳ API
   nào trả dữ liệu account, **Then** các giá trị đó không bao giờ được trả về.
3. **Given** một `IntegrationEndpoint` có credentials, **When** admin xem endpoint, **Then**
   `encryptedCredentials` không được trả và secret diff trong audit cũng được redact.
4. **Given** một delivery payload của đơn, **When** người xem không phải chủ đơn hoặc
   đơn chưa đạt điều kiện xem, **Then** payload giao hàng không được trả ra.
5. **Given** một payload nhạy cảm cần lưu, **When** ghi xuống DB, **Then** payload được
   mã hoá và có key version khi cần rotate.
6. **Given** một mã giảm giá shop, một mã mời game và một referral Hoàn Phí 247, **When**
   thiết kế nghiệp vụ, **Then** ba khái niệm này được giữ tách biệt.

---

### User Story 6 - Phân tầng module và ranh giới helper (Priority: P3)

Là người viết code trong repo, tôi cần biết đặt entity/service/controller ở đâu và
điều gì được phép nằm trong helper. Helper chỉ chứa logic thuần tuý, stateless; business
rule nằm ở service/domain module; module cấp cao gọi module cấp thấp qua service/port
để không có vòng import.

Nguồn: [BIZ-29](contracts/rule-business.md),
[Kiến trúc Module](contracts/rule-schema.md), [Ranh giới với Domain Service](contracts/rule-helper.md),
[Phân tầng trách nhiệm](contracts/structure-be.md),
[Phân tầng trách nhiệm FE](contracts/structure-fe.md).

**Why this priority**: Đây là quy ước phong cách và cấu trúc. Quan trọng để code mở rộng
được nhưng không ảnh hưởng trực tiếp hành vi nghiệp vụ, nên P3.

**Independent Test**: Rà soát cây `src/modules/` và các import: entity nằm đúng
`src/modules/<module>/entities/`, không có import barrel `index.ts` cho entity, không có
vòng import giữa module, và không helper nào chứa logic voucher/checkout/ví/inventory/
auth/bảo hành/dispatch.

**Acceptance Scenarios**:

1. **Given** một entity mới, **When** đặt vào repo, **Then** nó nằm trong
   `src/modules/<module>/entities/` và quan hệ TypeORM dùng direct import file.
2. **Given** một module cấp cao và một module cấp thấp, **When** module cấp cao cần
   module cấp thấp, **Then** nó gọi qua service/port công khai chứ không import ngược.
3. **Given** một helper mới, **When** viết, **Then** nó không truy cập DB, repository,
   request context, config động hay external API, và không chứa business rule.
4. **Given** một logic nghiệp vụ (tính discount voucher, kiểm tra số dư và ghi ledger, giữ
   bán inventory, validate refresh token, dispatch mã tiếp sức, duyệt bảo hành), **When**
   xác định nơi đặt, **Then** nó nằm ở service/domain tương ứng theo bảng ranh giới.
5. **Given** một lỗi bất thường trong helper, **When** xử lý, **Then** helper throw typed
   error hoặc để service xử lý qua exception filter, không nuốt lỗi nghiệp vụ bằng
   `null`/`undefined`/`false`.

---

### User Story 7 - Quy ước frontend và ranh giới FE/BE (Priority: P3)

Là người phát triển frontend, tôi cần quy ước về cấu trúc thư mục, phân tầng trách
nhiệm, visual style và ranh giới dữ liệu với backend: backend là nguồn dữ liệu chuẩn cho
server state, localStorage chỉ giữ token/session metadata hoặc draft nhẹ, và tiền luôn
giữ dạng decimal string.

Nguồn: [BIZ-29](contracts/rule-business.md),
[Quy ước Frontend](contracts/rule-conventions.md),
[Kiến trúc Frontend React](contracts/structure-fe.md),
[Quy ước Data và API](contracts/rule-conventions.md).

**Why this priority**: Là quy ước phong cách và hợp đồng ranh giới FE/BE. Không chặn
việc làm các mảng nghiệp vụ chính, nên P3.

**Independent Test**: Rà soát `MMO_Shopping_FE/src` theo checklist trong mục 10 của
`docs/rule/conventions.md`: layout không gọi API, component không gọi API/mock trực tiếp,
page có loading/empty/error/disabled state, dùng lại component/helper có sẵn, palette
dark SaaS được giữ, và route/nav khớp `APP_CONSTANTS.ROUTES`.

**Acceptance Scenarios**:

1. **Given** một trang mới, **When** xây dựng, **Then** page đặt ở `src/pages`, layout ở
   `src/layouts`, component dùng chung ở `src/components`, và không thêm route hay thư viện
   mới khi chưa cần.
2. **Given** một page có request hoặc submit, **When** hoàn thiện, **Then** có đủ loading,
   empty, error và disabled state.
3. **Given** dữ liệu cart, order hoặc wallet, **When** đọc, **Then** lấy từ backend làm
   nguồn chuẩn; localStorage không làm nguồn dữ liệu nghiệp vụ lâu dài.
4. **Given** một DTO backend khác shape UI, **When** ánh xạ, **Then** dùng mapper trong
   `src/common/mapping` và component không nhận DTO thô.
5. **Given** dữ liệu tiền từ API, **When** đưa vào model, **Then** giữ dạng decimal string
   và chỉ format ở tầng render hoặc formatter.
6. **Given** một thay đổi source frontend, **When** giao việc, **Then** đã chạy
   `pnpm lint` và `pnpm build`.

---

### Edge Cases

- **Admin thử mua bằng API cá nhân**: một phiên `ADMIN` gọi `POST /api/v1/checkout` vẫn
  phải bị tính giá khách hàng, vẫn trừ ví thật và vẫn chịu ràng buộc tồn kho như mọi
  `USER`; quyền quản trị không tự tạo giảm giá hay miễn thanh toán (`BIZ-06`).
- **Migration cũ thêm cột `seller_code` nhưng entity không khai báo**: schema thực tế và
  entity đang lệch nhau. Phải kiểm kê cột seller trong migration và schema thật, viết
  migration mới để đồng bộ, và không được suy ra DB đang chạy chỉ có các bản trong tài
  liệu (`BIZ-22`, `BIZ-23`).
- **Token cũ sau khi đổi role**: hệ thống không mặc định token cũ tự cập nhật quyền, và
  không mặc định mọi endpoint đều đọc lại DB; phải xem lại token/session khi đổi role và
  ghi rõ quyết định (`BIZ-24`).
- **Helper bị lạm dụng chứa business rule**: nếu helper chứa logic voucher, checkout,
  ví, inventory, auth, bảo hành hoặc dispatch thì helper phải được tách: phần logic
  thuần tuý ở lại helper, phần business rule chuyển về service/domain tương ứng.
- **Callback lặp lại**: callback payment/tool trùng phải trả kết quả đã xử lý trước đó và
  không ghi ledger hay giao hàng lần hai (`BIZ-15`).
- **Giao dịch ngoài trong transaction**: không gọi HTTP external API bên trong DB
  transaction; ghi `OutboxEvent` rồi worker xử lý sau commit.
- **Hai request cùng mua một hàng**: chỉ một request thành công; item `SOLD` không quay
  lại `AVAILABLE` (`BIZ-10`).
- **Voucher dùng vượt lượt hoặc hết hạn**: voucher redemption phải có bảng redemption làm
  source of truth, không chỉ dựa vào counter.
- **Gán role lạ khi tạo hoặc sửa account**: request phải bị từ chối theo hợp đồng đích,
  không tự tạo role từ chuỗi tùy ý (`BIZ-03`).
- **Đăng ký công khai cố chọn role `ADMIN`**: bị từ chối; đăng ký công khai luôn tạo
  `USER` (`BIZ-03`).
- **Mất admin hoạt động cuối cùng**: không được phép để lại trạng thái không có admin
  hoạt động (`BIZ-04`).

## Requirements *(mandatory)*

### Functional Requirements

<!--
  Mỗi FR dưới đây là một quy tắc cụ thể, truy được về mã `BIZ-*` trong
  contracts/rule-business.md hoặc về một mục cụ thể trong contracts/api-conventions.md,
  contracts/rule-schema.md, contracts/rule-helper.md và contracts/rule-conventions.md.
-->

- **FR-001**: Hệ thống MUST chỉ có một chủ thể bán hàng là shop; khách mua từ shop
  (`BIZ-01`).
- **FR-002**: Hệ thống MUST chỉ hỗ trợ hai role `USER` và `ADMIN`, trong đó chủ shop dùng
  `ADMIN` (`BIZ-02`).
- **FR-003**: Đăng ký công khai MUST luôn tạo tài khoản role `USER`; việc tạo hoặc sửa
  account MUST NOT tự tạo role từ chuỗi tùy ý (`BIZ-03`).
- **FR-004**: Hệ thống MUST NOT tự nâng tài khoản seller cũ thành admin và MUST NOT làm
  mất admin hoạt động cuối cùng (`BIZ-04`).
- **FR-005**: Backend MUST kiểm tra quyền và chủ sở hữu tài nguyên; frontend chỉ hỗ trợ
  trải nghiệm và MUST NOT vượt quyền (`BIZ-05`).
- **FR-006**: Admin thử mua qua API cá nhân MUST chỉ dùng dữ liệu cá nhân, giá khách hàng
  và cùng ràng buộc tiền/kho (`BIZ-06`).
- **FR-007**: Product, variant và inventory MUST thuộc shop; admin quản lý kho chung và
  MUST NOT có kho riêng của admin hay kho seller (`BIZ-07`).
- **FR-008**: Mỗi ô TikTok MUST đại diện cho một tài khoản cụ thể theo REQ-02, và đơn hàng
  MUST ghi nhận đúng tài khoản đó (`BIZ-08`).
- **FR-009**: Payload hàng số MUST được mã hoá khi lưu; list/detail admin MUST NOT lộ
  payload; giao hàng MUST đúng chủ đơn (`BIZ-09`).
- **FR-010**: Một inventory item MUST NOT được giao cho hai đơn; hàng ở trạng thái `SOLD`
  MUST NOT quay lại `AVAILABLE` (`BIZ-10`).
- **FR-011**: Checkout MUST xác thực giỏ, tính tiền ở backend, và ghi đơn/ledger/kho
  nhất quán trong một transaction; thiếu tiền hoặc hết hàng MUST hủy mọi thay đổi liên
  quan (`BIZ-11`).
- **FR-012**: Hệ thống MUST giữ snapshot giá, sản phẩm và bảo hành tại thời điểm mua
  (`BIZ-12`).
- **FR-013**: Luồng shop đích MUST NOT có sellerCode, seller discount, ví nhận tiền hay
  bước chia hoa hồng seller (`BIZ-13`).
- **FR-014**: Tiền MUST được giữ dạng decimal string ở API và TypeScript, và MUST được
  tính bằng công cụ tiền hiện có chứ không dùng phép tính số thực JS cho nghiệp vụ
  (`BIZ-14`).
- **FR-015**: Checkout, refund và callback MUST giữ cơ chế chống xử lý lặp theo hợp
  đồng từng API; gửi lại cùng yêu cầu MUST NOT ghi tiền hoặc giao hàng lần hai
  (`BIZ-15`).
- **FR-016**: Hoàn tiền MUST đi qua workflow và ledger, MUST NOT sửa số dư bằng UI hoặc
  sửa lịch sử cho khớp (`BIZ-16`).
- **FR-017**: Danh mục dịch vụ chính thức dành cho khách MUST là **Bán tài khoản TikTok**
  và **Buff tương tác** (`BIZ-18`).
- **FR-018**: Nhà cung cấp hoặc nhiều công cụ bên ngoài MUST NOT tự trở thành nhiều người
  bán trên website; shop vẫn chịu trách nhiệm với khách (`BIZ-19`).
- **FR-019**: API vận hành shop MUST kiểm tra quyền `ADMIN`; API cá nhân MUST kiểm tra
  phiên và quyền sở hữu dữ liệu; guard MUST thực thi quyền cho từng API (`BIZ-20`).
- **FR-020**: API seller MUST được giữ ở trạng thái ngừng phục vụ; việc gỡ API và xử lý
  dữ liệu lịch sử MUST được quyết định riêng (`BIZ-21`).
- **FR-021**: Mọi thay đổi schema MUST đi qua migration TypeORM mới; hệ thống MUST NOT
  sửa lịch sử migration đã phát hành và MUST NOT bật `synchronize` để tự xoá cấu trúc
  (`BIZ-22`).
- **FR-022**: Khi chuyển role seller, hệ thống MUST giữ account ID, ví, ledger, đơn và
  snapshot; archive/drop chỉ được thực hiện sau kiểm kê FK, consumer, sao lưu, thử khôi
  phục và đối soát (`BIZ-23`).
- **FR-023**: Việc đổi role MUST xem lại token/session đang tồn tại; hệ thống MUST NOT
  mặc định token cũ tự cập nhật và MUST NOT mặc định mọi endpoint đều đọc lại DB
  (`BIZ-24`).
- **FR-024**: Seed MUST NOT tạo lại seller, code hoặc rule giá seller, và MUST NOT quảng
  bá tài khoản demo cũ như cách vận hành shop (`BIZ-25`).
- **FR-025**: Tài liệu review MUST dẫn mã `BIZ-*` liên quan và dẫn kết quả kiểm thử
  (`BIZ-26`, `BIZ-28`).
- **FR-026**: Mọi phát biểu về hành vi trong tài liệu MUST phân biệt hành vi đã đối chiếu
  trong mã nguồn, yêu cầu khách đã xác nhận và quyết định còn mở (`BIZ-27`, `BIZ-28`).
- **FR-027**: API MUST dùng base URL `/api/v1` và envelope
  `{ success, data, message, errorCode }`; response danh sách MUST dùng `items`, `total`,
  `page`, `pageSize`, `totalPages` (API conventions — Envelope).
- **FR-028**: API MUST biểu diễn UUID dạng string, datetime dạng ISO 8601, tiền dạng decimal
  string tương thích `numeric(19,4)`, currency mặc định `VND`, và enum viết hoa theo
  `docs/database/entities.md` (API conventions — Kiểu dữ liệu).
- **FR-029**: Lỗi API MUST dùng error code chuẩn và trả `success: false`, `data: null`
  (API conventions — Error code chuẩn).
- **FR-030**: Header `Idempotency-Key` MUST là bắt buộc cho checkout, refund,
  support-code pay/retry và `POST /api/v1/deposits`; callback MUST dùng provider
  transaction id qua shared `IdempotencyRecord` (API conventions — Idempotency &
  concurrency).
- **FR-031**: Wallet, inventory, voucher redemption và warranty replacement MUST chạy
  trong DB transaction với row lock hoặc atomic conditional update; hệ thống MUST NOT
  gọi HTTP external API bên trong DB transaction mà phải ghi `OutboxEvent` rồi worker xử
  lý sau commit (API conventions — Idempotency & concurrency).
- **FR-032**: API MUST NOT trả `passwordHash`, refresh-token hash, inventory payload mã
  hoá, tool credentials, secret diff trong audit hoặc delivery payload ngoài quyền sở
  hữu (API conventions — Redaction; `BIZ-09`).
- **FR-033**: Mỗi endpoint Markdown MUST có đủ 10 mục: Endpoint, Mô tả, Request,
  Validation, Response, Ràng buộc nghiệp vụ, Idempotency, Transaction & concurrency,
  Dữ liệu nhạy cảm, Audit (API conventions — File endpoint bắt buộc có).
- **FR-034**: Schema MUST dùng `synchronize: false` ở mọi môi trường; entity của module
  đặt trong `src/modules/<module>/entities/`; quan hệ TypeORM MUST dùng direct import
  entity file, không dùng barrel `index.ts`; kiến trúc phải là modular monolith,
  DDD-inspired và không có vòng import nghiệp vụ (rule/schema.md — Kiến trúc Module,
  Migration).
- **FR-035**: Quy ước dữ liệu MUST giữ: primary key `uuid`, timestamp `timestamptz`, tiền
  `numeric(19,4)` trong DB và `string` trong TS, currency `char(3)` mặc định `VND`,
  table/column `snake_case`, enum PostgreSQL viết hoa, JSON chỉ dùng `jsonb` cho
  metadata/attributes linh hoạt (rule/schema.md — Naming & Type).
- **FR-036**: Mọi quantity MUST lớn hơn 0; tiền MUST không âm và transaction amount
  MUST lớn hơn 0; `discount_amount <= subtotal` và `total_amount = subtotal -
  discount_amount`; unique nullable MUST dùng partial unique index; một account MUST chỉ
  có một cart và một ví VND; voucher usage MUST có bảng redemption làm source of truth
  (rule/schema.md — Constraint & Transaction; entities.md — Ràng buộc Quan trọng).
- **FR-037**: Base entity MUST đặt tại `src/common/base/` với `UuidEntity`,
  `AuditableEntity` và `SoftDeletableEntity`; transaction entity MUST mặc định không
  soft delete để giữ audit trail (rule/schema.md — Base Entity).
- **FR-038**: Helper MUST chỉ chứa logic thuần tuý, stateless, tái sử dụng được; MUST NOT
  truy cập database, repository, request context, config động hoặc external API; MUST NOT
  chứa logic voucher, checkout, ví, inventory, auth, bảo hành hoặc mã tiếp sức; MUST NOT
  nuốt lỗi nghiệp vụ/bảo mật bằng cách trả `null`, `undefined` hoặc `false`
  (rule/helper.md — Nguyên tắc).
- **FR-039**: Tên hàm helper MUST là động từ rõ hành động và MUST khai báo type đầu
  vào/đầu ra rõ ràng, tránh `any` (rule/helper.md — Nguyên tắc).
- **FR-040**: Frontend MUST giữ cấu trúc thư mục hiện có, tái sử dụng layout, component,
  hook, helper đã có, giữ visual style dark SaaS/cyber marketplace, và MUST NOT thêm thư
  viện, route, API flow hoặc pattern mới nếu chưa thật sự cần (rule/conventions.md — Phạm
  Vi).
- **FR-041**: Frontend MUST giữ chiều import
  `routes -> layouts/pages -> components/hooks/common/stores/common/apis ->
  common/models/common/libs/common/const`; `common` MUST NOT import ngược từ `pages`,
  `layouts` hoặc component page-specific (rule/conventions.md — Phân Tầng Trách Nhiệm).
- **FR-042**: Frontend MUST giữ backend làm nguồn dữ liệu chuẩn cho cart, order, wallet,
  support request; localStorage MUST NOT làm nguồn dữ liệu nghiệp vụ lâu dài cho order,
  wallet hoặc payment; tiền từ API MUST giữ dạng decimal string và chỉ format ở tầng
  render hoặc formatter (rule/conventions.md — Quy ước Data Và API; structure/FE.md —
  Phân Tầng Trách Nhiệm).
- **FR-043**: Frontend MUST có loading, empty, error và disabled state cho page có request
  hoặc submit, và MUST đối chiếu route/nav với `APP_CONSTANTS.ROUTES` (rule/conventions.md
  — Quy ước Page, Checklist Trước Khi Hoàn Thành).
- **FR-044**: Kiểm thử bắt buộc trước khi giao việc MUST bao gồm: `npm run build`,
  `npm run lint`, migration up/down/up trên database test sạch, concurrency test cho
  wallet debit và inventory reservation, idempotency test cho payment callback, support
  callback và outbox worker, access-control test (user không xem order/ticket/claim của
  user khác), và secret redaction test (structure/BE.md — Kiểm Thử Bắt Buộc).

### Key Entities *(include if feature involves data)*

<!--
  Các entity dưới đây mô tả vai trò nghiệp vụ và thuộc tính chính, không gắn với
  cài đặt cụ thể. Nguồn: contracts/entities.md (mục 4) và contracts/user-story.md
  (mục 3 — Traceability Nhanh).
-->

- **Role**: Tập hợp quyền của tài khoản; trong thiết kế đích chỉ có `USER` (khách mua)
  và `ADMIN` (chủ shop). Một account thuộc đúng một role.
- **Account**: Tài khoản người dùng hoặc admin; định danh bằng email duy nhất, có
  `passwordHash` (không bao giờ trả ra API), trạng thái `ACTIVE`/`INACTIVE`/`SUSPENDED`,
  quan hệ 1-1 với `Cart` và `Wallet`, và 1-n với `AuthSession` và `Order`.
- **AuthSession**: Phiên đăng nhập của một account; lưu hash refresh token, thời hạn,
  thời điểm thu hồi, và session thay thế khi rotate token; phục vụ logout và logout-all.
- **Product**: Sản phẩm bán của shop; thuộc shop chung, không có trường seller; có
  danh sách `ProductVariant` và liên kết `ProductCategory`.
- **ProductVariant**: SKU bán được của một product; xác định mặt hàng và giá, có kiểu
  fulfillment (`AUTO`/`MANUAL`/`EXTERNAL`), thời hạn và thời hạn bảo hành; là đơn vị mà
  `CartItem` trỏ tới.
- **InventoryItem**: Một đơn vị hàng số có thể giao của một variant; payload được mã hoá
  khi lưu, có trạng thái `AVAILABLE`/`RESERVED`/`SOLD`/`VOID`, và thuộc tối đa một đơn.
- **Cart**: Giỏ hàng của một account; quan hệ 1-1 với account, chứa nhiều `CartItem`.
- **CartItem**: Một dòng giỏ; trỏ tới `ProductVariant`, `quantity > 0`, và không trùng
  variant trong cùng một cart.
- **Order**: Đơn hàng của khách; có `orderNumber` duy nhất, `orderType`
  (`STANDARD`/`SUPPORT_CODE`), trạng thái đơn, tổng tiền, và các ràng buộc
  `discount_amount <= subtotal`, `total_amount = subtotal - discount_amount`.
- **OrderItem**: Dòng đơn chứa snapshot của product/variant/giá/bảo hành tại thời điểm
  mua, `quantity > 0` và `total_amount = unit_price * quantity`.
- **Voucher**: Mã giảm giá của shop; có mã duy nhất, loại giảm giá, giá trị, khoảng
  thời gian hiệu lực và số lượt dùng.
- **Wallet**: Ví VND của một account; quan hệ 1-1 với account, `balance >= 0`, và là
  nơi mọi thay đổi số dư được ghi qua ledger.
- **PaymentTransaction**: Giao dịch với cổng nạp tiền/hoàn tiền; có `idempotencyKey` duy
  nhất, tham chiếu merchant duy nhất, `amount > 0`, provider và trạng thái giao dịch.
- **WalletTransaction**: Dòng ledger thay đổi số dư ví; có `idempotencyKey` duy nhất,
  `purpose`, `balanceAfter >= 0`, và liên kết tới `PaymentTransaction` hoặc `Order` khi
  có.
- **SupportCodeRequest**: Yêu cầu mã tiếp sức của user với `code` và `quantity`;
  chuyển từ `ACTIVE` sang `PROCESSING` sau khi thanh toán, giữ `resultFlags` kiểu
  `boolean[]` và trạng thái tổng kết.
- **SupportDispatch**: Một lần gửi một request tới một `IntegrationEndpoint`; lưu trạng
  thái, kết quả và cho phép retry khi lỗi.
- **IntegrationEndpoint**: Endpoint tool bên ngoài do shop cấu hình; có mã duy nhất, loại
  xác thực, timeout, độ ưu tiên và credentials mã hoá.
- **SupportTicket**: Thread hỗ trợ giữa user và admin; có trạng thái và chứa nhiều
  `SupportMessage`.
- **WarrantyClaim**: Yêu cầu bảo hành/đổi hàng; gắn với `OrderItem` và
  `InventoryItem` đã bán, trong hạn bảo hành snapshot, và khi được duyệt có thể gán
  `replacementInventoryItemId`.
- **OutboxEvent**: Hàng đợi side effect ghi trong cùng transaction, worker xử lý sau
  commit; có `status`, `attempts >= 0` và idempotency key.
- **AdminAuditLog**: Nhật ký hành động quản trị; ghi lại hành động và thay đổi nhưng
  phải redact secret diff.

## Success Criteria *(mandatory)*

### Measurable Outcomes

<!--
  Tiêu chí đo lường được và không phụ thuộc công nghệ cụ thể. Nguồn: các quy tắc
  kiểm thử bắt buộc trong contracts/structure-be.md (mục 7) và các mục checklist
  trong contracts/api-index.md.
-->

- **SC-001**: 100% endpoint mới trong `specs/*/contracts/` có đủ 10 mục bắt buộc và
  đạt tên file theo pattern `GET_`/`POST_`/`PATCH_`/`DELETE_`; script kiểm tra hợp đồng
  chạy không báo lỗi cho các file thuộc phạm vi đã chuyển đổi.
- **SC-002**: 100% yêu cầu checkout, refund, support-code pay/retry và nạp tiền được
  bảo vệ bằng `Idempotency-Key`; gửi lại cùng một yêu cầu không tạo thêm giao dịch ví,
  thêm dòng ledger hay thêm lần giao hàng.
- **SC-003**: Không có trường hợp một inventory item thuộc hai đơn hoặc hàng `SOLD` quay
  lại `AVAILABLE` trong khi chạy concurrency test cho wallet debit và inventory
  reservation.
- **SC-004**: Không có request nào làm thay đổi tiền hoặc kho mà không ghi được đủ
  dòng ledger và trạng thái kho tương ứng; mọi thay đổi tiền đều truy được về một
  `Idempotency-Key` hoặc một audit log.
- **SC-005**: 100% response API được kiểm tra không chứa `passwordHash`, refresh-token
  hash, inventory payload mã hoá, tool credentials, secret diff trong audit hoặc
  delivery payload ngoài quyền sở hữu.
- **SC-006**: Access-control test xác nhận một user không xem được order, ticket hoặc
  warranty claim của user khác trên toàn bộ endpoint liên quan.
- **SC-007**: Migration chạy up/down/up thành công trên database test sạch và không có
  migration đã phát hành nào bị sửa nội dung.
- **SC-008**: 100% thay đổi schema được ghi nhận bằng một file migration mới trong
  `src/database/migrations/` có timestamp mới hơn các file đã phát hành.
- **SC-009**: Không có helper nào trong `src/common/` chứa logic voucher, checkout, ví,
  inventory, auth, bảo hành hoặc dispatch; không có entity nào được import qua barrel
  `index.ts`.
- **SC-010**: Mỗi module mới có entity đặt đúng `src/modules/<module>/entities/`, và việc
  thêm entity mới không phải sửa lại entity của module khác.
- **SC-011**: Mỗi trang frontend có request hoặc submit có đủ loading, empty, error và
  disabled state, và route/nav khớp với `APP_CONSTANTS.ROUTES`.
- **SC-012**: Mọi thay đổi source frontend được giao kèm kết quả `pnpm lint` và
  `pnpm build` pass; mọi thay đổi backend được giao kèm kết quả `npm run build` và
  `npm run lint` pass.
- **SC-013**: 100% phát biểu về hành vi trong tài liệu `specs/` dẫn được về mã `BIZ-*`
  hoặc tới một mục cụ thể trong file quy ước; không có phát biểu trạng thái "đã sửa",
  "đã chạy", "đã bảo đảm" khi chưa có bằng chứng.
- **SC-014**: 100% user story trong `docs/database/userStory.md` (`US-USR-01..19`,
  `US-ADM-01..12`) có ít nhất một endpoint truy vết trong mục lục API, và script kiểm
  tra hợp đồng báo thiếu truy vết bằng 0 lỗi.
- **SC-015**: Không còn link gãy trong `specs/000-foundation/` khi chạy
  `node scripts/check-specs-links.mjs`.

## Assumptions

- Phạm vi của mảng nền tảng chỉ là **tài liệu và quy ước**; mảng này không tự thay đổi
  hành vi runtime của backend hay frontend.
- Tài liệu gốc trong `docs/` được giữ nguyên làm nguồn đối chiếu; khi sửa `specs/`,
  phải cập nhật cả hai nơi hoặc ghi rõ quyết định trong `specs/000-foundation/history/`
  (theo `specs/README.md`).
- Trạng thái hiện tại của các module trong source được lấy theo `docs/structure/BE.md`
  và `docs/structure/FE.md`; những phần ghi "đã đối chiếu source" giữ nguyên trạng thái
  đó, không được nâng thành "đã triển khai" mới.
- Mô hình một chủ shop và các role `USER`/`ADMIN` là trạng thái đích đã được xác nhận
  trong `docs/business/single-owner-shop.md` và `docs/changes/seller-role-disabled-2026-10-23.md`;
  việc archive/drop dữ liệu seller và gỡ API seller còn là quyết định riêng, chưa thực
  hiện.
- Việc chuyển dữ liệu seller cũ, bảo vệ admin cuối cùng và rà lại module analytics được
  ghi trong `docs/plan/single-owner-shop.md` là chưa thực hiện; mảng nền tảng chỉ ghi
  nhận quy tắc, không khẳng định các bước đó đã xong.
- Tài liệu frontend nằm ở repo khác (`MMO_Shopping_FE/`); các ràng buộc FE trong đặc tả
  này được lấy từ `docs/rule/conventions.md` và `docs/structure/FE.md`, không phải từ
  đọc trực tiếp source FE trong lần di chuyển này.
- Các mảng nghiệp vụ `001`–`004` được tạo song song bởi các phần khác; link chéo giữa
  các mảng chỉ hợp lệ khi thư mục đích đã được tạo, và script kiểm tra link là nguồn
  xác nhận.
- Base URL `/api/v1` và envelope `{ success, data, message, errorCode }` giữ nguyên theo
  `docs/api/conventions.md`; không có yêu cầu đổi version API trong phạm vi này.
- Rating/review không thuộc V1; bộ lọc theo rating chuyển sang V2 theo
  `docs/database/userStory.md` (`US-USR-07`).
- Kiểm thử chạy được trong môi trường cần database test sạch cho migration và
  concurrency test; nếu môi trường chưa có, các task kiểm thử tương ứng được ghi nhận
  là "chưa chạy" thay vì "đã bảo đảm".
- `BIZ-17` (chốt cách báo giá và tính tiền cho Buff tương tác trước khi triển khai thanh
  toán) là quyết định còn mở trong `contracts/rule-business.md`, không phải hành vi đã
  triển khai nên chưa có FR riêng; mảng nghiệp vụ Buff tương tác sẽ cụ thể hoá khi chốt.
