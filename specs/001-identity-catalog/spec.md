# Feature Specification: Identity và Catalog (tài khoản, phiên đăng nhập, danh mục sản phẩm)

**Feature Branch**: `001-identity-catalog`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Hợp đồng API và nghiệp vụ của hai module nền: identity (đăng ký, đăng nhập, refresh/logout/session, quản lý account và role dành cho admin) và catalog (category, product, variant — phần public cho khách và phần admin cho chủ shop)."

## User Scenarios & Testing *(mandatory)*

<!--
  Mảng này gồm 28 file hợp đồng endpoint: 12 file identity và 16 file catalog, đều đã được
  copy nguyên văn từ docs/api/ sang contracts/ (chỉ sửa link tương đối). Mỗi user story là
  một nhóm endpoint có thể rà soát và kiểm thử độc lập. Quy ước chung (envelope,
  pagination, error code) nằm ở ../000-foundation/contracts/api-conventions.md.
-->

### User Story 1 - Đăng ký và đăng nhập (Priority: P1)

Là khách mua hàng, tôi đăng ký một tài khoản bằng email và mật khẩu rồi đăng nhập để nhận
access token và refresh token. Đăng ký công khai luôn tạo role `USER`, đồng thời tạo giỏ
hàng và ví VND mặc định trong cùng một transaction.

Nguồn: [POST /auth/register](contracts/identity/POST_register.md),
[POST /auth/login](contracts/identity/POST_login.md),
[US-USR-01..02](../000-foundation/contracts/user-story.md),
[BIZ-02, BIZ-03](../000-foundation/contracts/rule-business.md).

**Why this priority**: Không có tài khoản và phiên đăng nhập thì mọi API cá nhân và admin
(giỏ hàng, ví, đơn hàng, quản trị) đều không dùng được.

**Independent Test**: Rà soát `src/modules/identity/controllers/auth.controller.ts`,
`src/modules/identity/services/auth.service.ts` và chạy
`src/modules/identity/services/auth.service.spec.ts`; gọi tay register rồi login trên
database test sạch và đối chiếu response với hai file hợp đồng.

**Acceptance Scenarios**:

1. **Given** một email chưa tồn tại, **When** gọi `POST /api/v1/auth/register` với `email`,
   `password` (và `displayName` tuỳ chọn), **Then** tạo `Account` role `USER`, `Cart` và
   `Wallet` VND trong cùng transaction.
2. **Given** một email đã được đăng ký, **When** đăng ký lại, **Then** trả
   `409 EMAIL_ALREADY_EXISTS`.
3. **Given** một account hợp lệ, **When** gọi `POST /api/v1/auth/login` đúng
   email/password, **Then** trả `201` với `account` và `tokens` (`accessToken`,
   `refreshToken`, `expiresIn`), tạo auth session và cập nhật `lastLoginAt`.
4. **Given** body đăng ký cố truyền role (`SELLER` hoặc chuỗi lạ), **When** request tới
   controller, **Then** role không được chấp nhận từ đăng ký công khai (`BIZ-03`).

---

### User Story 2 - Refresh, logout và thông tin phiên (Priority: P1)

Là người dùng đã đăng nhập, tôi làm mới access token bằng refresh token, đăng xuất phiên
hiện tại hoặc mọi thiết bị, và xem profile của chính mình. Refresh token chỉ lưu dạng hash,
được rotate sau mỗi lần dùng và phát hiện reuse.

Nguồn: [POST /auth/refresh](contracts/identity/POST_refresh.md),
[POST /auth/logout](contracts/identity/POST_logout.md),
[POST /auth/logout-all](contracts/identity/POST_logout_all.md),
[GET /auth/me](contracts/identity/GET_me.md),
[US-USR-03..04, US-ADM-12](../000-foundation/contracts/user-story.md).

**Why this priority**: Phiên đăng nhập an toàn là điều kiện để bảo vệ ví, đơn hàng và
quyền admin; lỗi reuse token hoặc logout không thu hồi là rủi ro bảo mật trực tiếp.

**Independent Test**: Chạy `auth.service.spec.ts`; thủ công: login, refresh hai lần với
cùng một refresh token cũ và kiểm tra token family bị thu hồi; logout rồi gọi `/auth/me`.

**Acceptance Scenarios**:

1. **Given** một refresh token hợp lệ, **When** gọi `POST /api/v1/auth/refresh`, **Then**
   rotate refresh token và phát access token mới; refresh token cũ không dùng lại được.
2. **Given** một refresh token đã được rotate, **When** gửi lại token cũ (reuse), **Then**
   toàn bộ token family bị revoke.
3. **Given** một phiên đang hoạt động, **When** gọi `POST /api/v1/auth/logout`, **Then**
   chỉ session hiện tại bị thu hồi.
4. **Given** nhiều phiên còn hiệu lực, **When** gọi `POST /api/v1/auth/logout-all`,
   **Then** mọi session còn hiệu lực của account bị thu hồi.
5. **Given** access token hợp lệ, **When** gọi `GET /api/v1/auth/me`, **Then** trả profile,
   role và trạng thái của principal hiện tại, không trả `passwordHash` hay refresh-token hash.

---

### User Story 3 - Admin quản lý account và role (Priority: P2)

Là chủ shop (`ADMIN`), tôi tìm kiếm, xem, tạo, sửa (đổi tên hiển thị, trạng thái, role) và
xoá mềm account; tôi cũng xem danh sách role hợp lệ. Role đích chỉ gồm `USER` và `ADMIN`.

Nguồn: [GET /admin/accounts](contracts/identity/GET_admin_accounts.md),
[GET /admin/accounts/{id}](contracts/identity/GET_admin_accounts_id.md),
[POST /admin/accounts](contracts/identity/POST_admin_accounts.md),
[PATCH /admin/accounts/{id}](contracts/identity/PATCH_admin_accounts_id.md),
[DELETE /admin/accounts/{id}](contracts/identity/DELETE_admin_accounts_id.md),
[GET /admin/roles](contracts/identity/GET_admin_roles.md),
[US-ADM-03](../000-foundation/contracts/user-story.md),
[BIZ-02..05](../000-foundation/contracts/rule-business.md).

**Why this priority**: Cần cho vận hành shop nhưng chỉ có thể dùng được sau khi có đăng
nhập (US2) và ít người dùng hơn các luồng khách.

**Independent Test**: Chạy `src/modules/identity/services/account.service.spec.ts`; gọi tay
các endpoint với token `USER` (phải bị `FORBIDDEN`) và token `ADMIN`; thử `roleCode:
"SELLER"` và kiểm tra HTTP 400.

**Acceptance Scenarios**:

1. **Given** token `ADMIN`, **When** gọi `GET /api/v1/admin/accounts` với `page`, `pageSize`,
   `search`, `role`, `status`, **Then** trả danh sách phân trang theo envelope chuẩn.
2. **Given** token `ADMIN`, **When** gọi `POST /api/v1/admin/accounts` với `roleCode`
   `USER` hoặc `ADMIN`, **Then** tạo account; `roleCode` `SELLER` hoặc role lạ bị từ chối
   HTTP 400 và không có role mới nào được tự tạo (`BIZ-03`).
3. **Given** token `ADMIN`, **When** `PATCH /api/v1/admin/accounts/{id}` đổi
   `displayName`, `status` hoặc `roleCode`, **Then** cập nhật; suspend/activate và đổi role
   đều dùng endpoint này.
4. **Given** token `USER`, **When** gọi bất kỳ endpoint `/admin/...`, **Then** trả
   `FORBIDDEN` (`BIZ-05`).
5. **Given** `GET /api/v1/admin/roles`, **When** gọi, **Then** chỉ trả role `USER` và
   `ADMIN`; row `SELLER` cũ nếu còn trong DB không được trả thành lựa chọn.

---

### User Story 4 - Khách duyệt category và sản phẩm đang bán (Priority: P1)

Là khách (chưa cần đăng nhập), tôi xem danh sách category, danh sách sản phẩm đang bán có
lọc theo category/khoảng giá/tồn kho, và chi tiết một sản phẩm gồm mô tả, ảnh, variant,
giá, tồn kho khả dụng và chính sách bảo hành.

Nguồn: [GET /categories](contracts/catalog/GET_categories.md),
[GET /products](contracts/catalog/GET_products.md),
[GET /products/{id}](contracts/catalog/GET_products_id.md),
[US-USR-05..07](../000-foundation/contracts/user-story.md).

**Why this priority**: Đây là mặt tiền bán hàng; khách không xem được sản phẩm thì không
có luồng mua.

**Independent Test**: Chạy `src/modules/catalog/services/catalog.service.spec.ts`; gọi
`GET /api/v1/products` với product `ACTIVE`, `INACTIVE` và đã xoá mềm để xác nhận chỉ
product/variant `ACTIVE`, chưa xoá mềm xuất hiện.

**Acceptance Scenarios**:

1. **Given** có product `ACTIVE` và `INACTIVE`, **When** khách gọi
   `GET /api/v1/products`, **Then** chỉ product/variant `ACTIVE`, chưa soft delete và còn
   khả năng bán được trả về, phân trang với `items`, `total`, `page`, `pageSize`,
   `totalPages`.
2. **Given** query `categoryId`, `minPrice`, `maxPrice`, `inStock`, **When** gọi danh sách,
   **Then** kết quả được lọc tương ứng; không có filter theo điểm đánh giá vì V1 chưa có
   domain đánh giá.
3. **Given** một product hợp lệ, **When** gọi `GET /api/v1/products/{id}`, **Then** trả mô
   tả, ảnh, category, variant, tồn kho khả dụng (`availableQuantity`) và chính sách bảo hành.
4. **Given** `GET /api/v1/categories` với `parentId?` và `includeChildren?`, **When** gọi,
   **Then** trả cây/danh sách category đang hoạt động.
5. **Given** giá, **When** hiển thị, **Then** `price` và `minPrice` là decimal string.

---

### User Story 5 - Admin quản lý category (Priority: P2)

Là chủ shop, tôi tạo, xem, tìm kiếm, sửa (tên, slug, parent, trạng thái) và xoá mềm
category; danh sách admin gồm cả category inactive nếu được lọc.

Nguồn: [GET /admin/categories](contracts/catalog/GET_admin_categories.md),
[GET /admin/categories/{id}](contracts/catalog/GET_admin_categories_id.md),
[POST /admin/categories](contracts/catalog/POST_admin_categories.md),
[PATCH /admin/categories/{id}](contracts/catalog/PATCH_admin_categories_id.md),
[DELETE /admin/categories/{id}](contracts/catalog/DELETE_admin_categories_id.md),
[US-ADM-01](../000-foundation/contracts/user-story.md).

**Why this priority**: Category là cấu trúc điều hướng; cần có trước khi gán cho product
nhưng không chặn việc xem sản phẩm đã có.

**Independent Test**: Chạy `catalog.service.spec.ts`; gọi tay tạo category cha/con, đổi
`parentId`, xoá mềm và kiểm tra bản ghi `AdminAuditLog` tương ứng.

**Acceptance Scenarios**:

1. **Given** token `ADMIN`, **When** `POST /api/v1/admin/categories` với `name` (và `slug?`,
   `parentId?`, `status?`), **Then** tạo category và ghi `AdminAuditLog`.
2. **Given** token `ADMIN`, **When** `PATCH /api/v1/admin/categories/{id}`, **Then** cập
   nhật tên, slug, parent, trạng thái và ghi `AdminAuditLog`.
3. **Given** category còn ràng buộc bán hàng cản trở, **When** `DELETE
   /api/v1/admin/categories/{id}`, **Then** không xoá mềm được; nếu không còn ràng buộc thì
   soft delete. [NEEDS CLARIFICATION: "ràng buộc bán hàng cản trở" chưa được định nghĩa cụ
   thể (có product gắn category, hay category con?) và chưa có error code riêng trong hợp
   đồng.]

---

### User Story 6 - Admin quản lý product và variant (Priority: P2)

Là chủ shop, tôi tạo product cùng category mapping ban đầu, sửa product (tên, slug, mô tả,
ảnh, danh sách category, category chính, trạng thái), xoá mềm product, và quản lý variant
(SKU) gồm tạo, sửa giá/trạng thái/fulfillment/bảo hành và xoá mềm. Xoá variant không ảnh
hưởng snapshot đơn hàng cũ.

Nguồn: [GET /admin/products](contracts/catalog/GET_admin_products.md),
[GET /admin/products/{id}](contracts/catalog/GET_admin_products_id.md),
[POST /admin/products](contracts/catalog/POST_admin_products.md),
[PATCH /admin/products/{id}](contracts/catalog/PATCH_admin_products_id.md),
[DELETE /admin/products/{id}](contracts/catalog/DELETE_admin_products_id.md),
[POST /admin/products/{id}/variants](contracts/catalog/POST_admin_products_id_variants.md),
[PATCH /admin/variants/{id}](contracts/catalog/PATCH_admin_variants_id.md),
[DELETE /admin/variants/{id}](contracts/catalog/DELETE_admin_variants_id.md),
[US-ADM-01](../000-foundation/contracts/user-story.md).

**Why this priority**: Là cách duy nhất đưa hàng lên bán; cần cho vận hành nhưng phụ thuộc
category (US5) và quyền admin (US3).

**Independent Test**: Chạy `catalog.service.spec.ts`; gọi tay tạo product với
`categoryIds`/`primaryCategoryId`, thêm variant, đổi giá, xoá variant rồi kiểm tra đơn cũ
(nếu có) giữ nguyên snapshot và product vẫn ẩn khỏi public list sau khi xoá mềm.

**Acceptance Scenarios**:

1. **Given** token `ADMIN`, **When** `POST /api/v1/admin/products` với `name` và tuỳ chọn
   `slug`, `description`, `imageUrls`, `categoryIds`, `primaryCategoryId`, `status`,
   **Then** tạo product cùng category mapping ban đầu và ghi `AdminAuditLog`.
2. **Given** product tồn tại, **When** `POST /api/v1/admin/products/{id}/variants` với
   `sku`, `name`, `price`, `fulfillmentType` (và `currency?`, `status?`, `warrantyDays?`),
   **Then** tạo SKU bán cho product.
3. **Given** variant tồn tại, **When** `PATCH /api/v1/admin/variants/{id}` đổi `name`,
   `price`, `status`, `fulfillmentType`, `warrantyDays`, **Then** cập nhật và ghi
   `AdminAuditLog`.
4. **Given** variant đã có trong đơn cũ, **When** `DELETE /api/v1/admin/variants/{id}`,
   **Then** soft delete/deactivate và snapshot đơn cũ không bị ảnh hưởng.
5. **Given** product bị `DELETE /api/v1/admin/products/{id}`, **When** khách gọi danh sách
   công khai, **Then** product không còn xuất hiện.
6. **Given** token `USER` hoặc không token, **When** gọi bất kỳ endpoint `/admin/...` của
   catalog, **Then** bị từ chối (`BIZ-05`).

---

### Edge Cases

- Email đăng ký trùng khác hoa/thường: [NEEDS CLARIFICATION: hợp đồng chỉ nêu "email trùng
  trả `409 EMAIL_ALREADY_EXISTS`", chưa nêu chuẩn hoá chữ hoa/thường.]
- Refresh token reuse: toàn bộ token family bị revoke; client phải đăng nhập lại.
- `POST /auth/logout` có `refreshToken?` tuỳ chọn trong body; nguồn không mô tả khác biệt
  hành vi khi có/không có. [NEEDS CLARIFICATION: logout dựa vào session của access token
  hay vào `refreshToken` trong body?]
- Admin hoạt động cuối cùng: quy tắc `BIZ-04` yêu cầu không làm mất admin hoạt động cuối
  cùng, nhưng [PATCH](contracts/identity/PATCH_admin_accounts_id.md) ghi rõ việc bảo vệ này
  "vẫn là việc chưa triển khai"; [DELETE](contracts/identity/DELETE_admin_accounts_id.md)
  chỉ nói "không vi phạm constraint nghiệp vụ". Xem [NEEDS CLARIFICATION] ở FR-014.
- Đổi role account: token/session đang tồn tại không mặc định tự cập nhật (`BIZ-24`); guard
  đọc quyền từ account/session hiện tại. [NEEDS CLARIFICATION: chưa chốt chính sách thu hồi
  session khi đổi role.]
- Account seller cũ: có quyền hiệu lực `USER`; role lưu trong DB chỉ đổi khi admin chủ động
  cập nhật, không tự lên `ADMIN` (`BIZ-04`).
- Category/product/variant đã soft delete: không xuất hiện ở API public; snapshot đơn hàng
  cũ giữ nguyên.
- Mâu thuẫn nhỏ trong nguồn: mục "Headers" của file nguồn dùng văn bản chung cho mọi
  endpoint (ví dụ nhắc `Idempotency-Key` và callback) nên không phản ánh riêng từng endpoint;
  mục "Error codes" cũng là danh sách chung. Chỉ coi dòng mô tả và mục "Ràng buộc nghiệp
  vụ" là nội dung đặc thù. Các file identity còn lặp ràng buộc về register/refresh/logout ở
  mọi endpoint, kể cả endpoint không liên quan.

## Requirements *(mandatory)*

### Functional Requirements

**Identity — đăng ký, đăng nhập**

- **FR-001**: `POST /api/v1/auth/register` (Public) PHẢI tạo `Account` role `USER`, `Cart`
  và `Wallet` VND trong cùng một transaction. Nguồn: [register](contracts/identity/POST_register.md), `US-USR-01`.
- **FR-002**: Email trùng khi đăng ký PHẢI trả `409 EMAIL_ALREADY_EXISTS`. Nguồn:
  [register](contracts/identity/POST_register.md).
- **FR-003**: Đăng ký công khai PHẢI luôn tạo role `USER`; role `SELLER` hoặc chuỗi tuỳ ý
  không được chấp nhận. Nguồn: [BIZ-03](../000-foundation/contracts/rule-business.md).
- **FR-004**: `POST /api/v1/auth/login` (Public) PHẢI xác thực email/password, tạo auth
  session, cập nhật `lastLoginAt` và trả `account` cùng `tokens`
  (`accessToken`, `refreshToken`, `expiresIn`). Nguồn: [login](contracts/identity/POST_login.md), `US-USR-02`.
- **FR-005**: Mật khẩu PHẢI được hash; response không bao giờ trả `passwordHash`. Nguồn:
  `US-USR-01` trong [user-story](../000-foundation/contracts/user-story.md), mục "Dữ liệu nhạy cảm" của mọi file hợp đồng.

**Identity — refresh, logout, session**

- **FR-006**: Refresh token PHẢI luôn lưu dạng hash và được rotate sau mỗi lần dùng. Nguồn:
  [refresh](contracts/identity/POST_refresh.md), `US-USR-03`.
- **FR-007**: Khi phát hiện refresh token reuse, hệ thống PHẢI revoke toàn bộ token family.
  Nguồn: [refresh](contracts/identity/POST_refresh.md).
- **FR-008**: `POST /api/v1/auth/logout` (User/Admin) PHẢI thu hồi session hiện tại; body
  nhận `refreshToken?`. Nguồn: [logout](contracts/identity/POST_logout.md), `US-USR-04`, `US-ADM-12`.
- **FR-009**: `POST /api/v1/auth/logout-all` (User/Admin) PHẢI thu hồi toàn bộ session còn
  hiệu lực của account. Nguồn: [logout-all](contracts/identity/POST_logout_all.md).
- **FR-010**: `GET /api/v1/auth/me` (User/Admin) PHẢI trả profile, role và trạng thái của
  principal hiện tại. Nguồn: [me](contracts/identity/GET_me.md).

**Identity — quản trị account và role**

- **FR-011**: Mọi endpoint `/api/v1/admin/accounts` và `/api/v1/admin/roles` PHẢI yêu cầu
  `ADMIN`; quyền do backend thực thi. Nguồn: [BIZ-05, BIZ-20](../000-foundation/contracts/rule-business.md).
- **FR-012**: `GET /api/v1/admin/accounts` PHẢI hỗ trợ `page`, `pageSize`, `search?`,
  `role?`, `status?` và trả danh sách phân trang. Nguồn: [list accounts](contracts/identity/GET_admin_accounts.md).
- **FR-013**: `POST /api/v1/admin/accounts` PHẢI nhận `email`, `password`, `roleCode`
  (`USER`/`ADMIN`), `displayName?`, `status?`, không nhận password hash, và PHẢI từ chối
  `SELLER`/role lạ bằng HTTP 400; service chỉ tìm role được khởi tạo trước. Nguồn:
  [create account](contracts/identity/POST_admin_accounts.md), `BIZ-03`.
- **FR-014**: `PATCH /api/v1/admin/accounts/{id}` PHẢI cho đổi `displayName?`, `status?`,
  `roleCode?` (chỉ `USER`/`ADMIN`); suspend/activate và đổi role dùng endpoint này. Hệ
  thống PHẢI không làm mất admin hoạt động cuối cùng. [NEEDS CLARIFICATION: nguồn
  [PATCH](contracts/identity/PATCH_admin_accounts_id.md) ghi bảo vệ admin cuối cùng là
  "chưa triển khai"; chưa rõ error code, và chưa rõ có áp dụng cho DELETE không.]
- **FR-015**: `DELETE /api/v1/admin/accounts/{id}` PHẢI soft delete hoặc deactivate account
  khi không vi phạm constraint nghiệp vụ. Nguồn: [delete account](contracts/identity/DELETE_admin_accounts_id.md).
- **FR-016**: `GET /api/v1/admin/accounts/{id}` PHẢI trả chi tiết account và role, không
  trả secret/session hash. Nguồn: [get account](contracts/identity/GET_admin_accounts_id.md).
- **FR-017**: `GET /api/v1/admin/roles` PHẢI chỉ trả role `USER` và `ADMIN` (row `SELLER`
  cũ không được trả). Nguồn: [roles](contracts/identity/GET_admin_roles.md), `BIZ-02`.
- **FR-018**: Không tự nâng account seller cũ thành admin; quyền hiệu lực của account
  seller cũ là `USER`. Nguồn: [BIZ-04](../000-foundation/contracts/rule-business.md),
  [PATCH](contracts/identity/PATCH_admin_accounts_id.md).

**Catalog — public**

- **FR-019**: `GET /api/v1/categories` (Public) PHẢI trả cây/danh sách category đang hoạt
  động, hỗ trợ `parentId?` và `includeChildren?`. Nguồn: [categories](contracts/catalog/GET_categories.md).
- **FR-020**: `GET /api/v1/products` (Public) PHẢI chỉ trả `Product`/`ProductVariant`
  `ACTIVE`, chưa soft delete và còn khả năng bán; hỗ trợ `page`, `pageSize`, `categoryId?`,
  `minPrice?`, `maxPrice?`, `inStock?`. Nguồn: [products](contracts/catalog/GET_products.md), `US-USR-05`, `US-USR-07`.
- **FR-021**: Mỗi item của danh sách product PHẢI cùng shape với chi tiết product; `variants`
  chỉ chứa variant `ACTIVE` với fulfillment `AUTO`; `price`/`minPrice` là decimal string.
  Nguồn: [products](contracts/catalog/GET_products.md). [NEEDS CLARIFICATION: ràng buộc
  fulfillment `AUTO` chỉ xuất hiện trong ghi chú của GET_products, không có trong mô tả
  GET_products_id.]
- **FR-022**: V1 KHÔNG nhận filter theo điểm đánh giá vì chưa có domain đánh giá. Nguồn:
  [products](contracts/catalog/GET_products.md), `US-USR-07`.
- **FR-023**: `GET /api/v1/products/{id}` (Public) PHẢI trả mô tả, ảnh, category, variant,
  tồn kho khả dụng và chính sách bảo hành. Nguồn: [product detail](contracts/catalog/GET_products_id.md), `US-USR-06`.

**Catalog — admin**

- **FR-024**: Mọi endpoint `/api/v1/admin/categories|products|variants` PHẢI yêu cầu
  `ADMIN`. Nguồn: [BIZ-05, BIZ-20](../000-foundation/contracts/rule-business.md).
- **FR-025**: Mọi thay đổi admin lên product/category/variant PHẢI ghi `AdminAuditLog`.
  Nguồn: mục "Ràng buộc nghiệp vụ" của mọi file trong [contracts/catalog/](contracts/catalog/POST_admin_products.md).
- **FR-026**: Category admin PHẢI hỗ trợ tạo (`name`, `slug?`, `parentId?`, `status?`), xem,
  danh sách (`page`, `pageSize`, `search?`, `status?`), sửa (`name?`, `slug?`, `parentId?`,
  `status?`) và xoá mềm. Nguồn: [create](contracts/catalog/POST_admin_categories.md),
  [list](contracts/catalog/GET_admin_categories.md), [detail](contracts/catalog/GET_admin_categories_id.md),
  [update](contracts/catalog/PATCH_admin_categories_id.md), [delete](contracts/catalog/DELETE_admin_categories_id.md).
- **FR-027**: Xoá mềm category chỉ được phép nếu không còn ràng buộc bán hàng cản trở. Nguồn:
  [delete category](contracts/catalog/DELETE_admin_categories_id.md). [NEEDS CLARIFICATION:
  xem US5 scenario 3.]
- **FR-028**: Product admin PHẢI hỗ trợ tạo (`name`, `slug?`, `description?`, `imageUrls?`,
  `categoryIds?`, `primaryCategoryId?`, `status?`) cùng category mapping ban đầu, danh sách
  (`page`, `pageSize`, `search?`, `status?`, `categoryId?`), xem, sửa cùng các trường trên
  và xoá mềm/archive ẩn khỏi public list. Nguồn: [create](contracts/catalog/POST_admin_products.md),
  [list](contracts/catalog/GET_admin_products.md), [detail](contracts/catalog/GET_admin_products_id.md),
  [update](contracts/catalog/PATCH_admin_products_id.md), [delete](contracts/catalog/DELETE_admin_products_id.md).
- **FR-029**: Variant admin PHẢI hỗ trợ tạo SKU (`sku`, `name`, `price`, `fulfillmentType`,
  `currency?`, `status?`, `warrantyDays?`), sửa (`name?`, `price?`, `status?`,
  `fulfillmentType?`, `warrantyDays?`) và xoá mềm/deactivate mà không ảnh hưởng snapshot
  order cũ. Nguồn: [create](contracts/catalog/POST_admin_products_id_variants.md),
  [update](contracts/catalog/PATCH_admin_variants_id.md), [delete](contracts/catalog/DELETE_admin_variants_id.md).

**Chung**

- **FR-030**: Mọi response PHẢI dùng envelope `{ success, data, message, errorCode }`; list
  dùng `items`, `total`, `page`, `pageSize`, `totalPages`; tiền là decimal string; enum viết
  hoa. Nguồn: [api-conventions](../000-foundation/contracts/api-conventions.md).
- **FR-031**: Response chỉ trả dữ liệu thuộc quyền truy cập của caller; không trả
  `passwordHash`, refresh-token hash hay secret. Nguồn: mục "Dữ liệu nhạy cảm" của mọi file
  hợp đồng.
- **FR-032**: Write nhiều bảng (đăng ký, tạo product kèm category mapping) PHẢI chạy trong
  transaction; xung đột cập nhật đồng thời trả `409 CONCURRENT_MODIFICATION`. Nguồn: mục
  "Transaction & concurrency" của mọi file hợp đồng.

### Key Entities

- **Account**: tài khoản đăng nhập; email duy nhất, mật khẩu hash, `displayName`, `status`,
  `lastLoginAt`, role. Code: `src/modules/identity/entities/account.entity.ts`. Đặc tả
  entity đầy đủ ở [entities](../000-foundation/contracts/entities.md).
- **Role**: `USER` hoặc `ADMIN` (`SELLER` cũ chỉ còn là dữ liệu lịch sử). Code:
  `src/modules/identity/entities/role.entity.ts`.
- **AuthSession**: phiên đăng nhập, lưu refresh token dạng hash, token family, thời điểm
  phát hiện reuse. Code: `src/modules/identity/entities/auth-session.entity.ts`.
- **Category**: danh mục có cây cha/con, slug, trạng thái. Code:
  `src/modules/catalog/entities/category.entity.ts`.
- **Product**: sản phẩm có mô tả, ảnh, trạng thái, gắn nhiều category qua
  `ProductCategory` (có category chính). Code:
  `src/modules/catalog/entities/product.entity.ts`, `product-category.entity.ts`.
- **ProductVariant**: SKU bán có `sku`, `price`, `currency`, `status`, `fulfillmentType`,
  `warrantyDays`. Code: `src/modules/catalog/entities/product-variant.entity.ts`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Cả 28 file hợp đồng (12 identity, 16 catalog) có bản copy trong `contracts/`
  và `node scripts/check-specs-links.mjs specs/001-identity-catalog` báo 0 link gãy trong
  phạm vi mảng này (ngoại trừ link chéo mảng chờ mảng khác hoàn thành).
- **SC-002**: 100% endpoint admin trả lỗi quyền cho token `USER` hoặc không token (`BIZ-05`).
- **SC-003**: Đăng ký công khai không thể tạo role khác `USER`; tạo/sửa account bằng
  `SELLER` hoặc role lạ luôn bị HTTP 400 (`BIZ-03`).
- **SC-004**: Dùng lại một refresh token đã rotate luôn dẫn tới thu hồi toàn bộ token family.
- **SC-005**: Public API catalog không bao giờ trả product/variant `INACTIVE` hoặc đã soft
  delete.
- **SC-006**: Mọi thao tác admin ghi lên category/product/variant tạo đúng một bản ghi
  `AdminAuditLog`.
- **SC-007**: Không response nào chứa `passwordHash` hoặc refresh-token hash.
- **SC-008**: `npm run build` và `npm run lint` pass; `npm run test` chạy được các spec
  `auth.service.spec.ts`, `account.service.spec.ts`, `catalog.service.spec.ts`.
