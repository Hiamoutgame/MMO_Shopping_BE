# Feature Specification: Mô hình một chủ shop, tạm ngừng seller, hai dịch vụ chính

**Feature Branch**: `004-single-owner-shop`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Chuyển MMO Shopping sang mô hình một chủ shop (`ADMIN` bán, `USER` mua), tạm ngừng role seller (API trả 410), cung cấp đúng hai dịch vụ là Bán tài khoản TikTok và Buff tương tác, tách biệt mã giảm giá / mã mời game / giới thiệu Hoàn Phí 247, và nạp tiền ví qua SePay."

Dự thảo tích hợp B2B cho phép USER mua tài khoản TikTok của shop qua API để bán lại trên kênh của họ. [Spec API bán lại 007](../007-user-partner-api/spec.md)

## User Scenarios & Testing *(mandatory)*

<!--
  Mảng này gồm nhiều lớp có trạng thái khác nhau. Mỗi User Story ghi rõ phần ĐÃ TRIỂN KHAI
  (theo bản ghi thay đổi 23/10/2026 và source) và phần CÒN MỞ (theo plan, chưa làm).
  Nguồn: contracts/business/single-owner-shop.md (cập nhật 03/12/2026), history/plan-single-owner-shop.md,
  history/changes/*.md.
-->

### User Story 1 - Mô hình một chủ shop: chỉ USER và ADMIN, seller tạm ngừng (Priority: P1)

Là chủ dự án, tôi cần hệ thống chỉ còn hai quyền: `ADMIN` (chủ shop, đăng bán và vận hành) và
`USER` (khách mua). Role `SELLER`, hồ sơ chờ duyệt, mã seller và ưu đãi seller bị tạm ngừng;
dữ liệu lịch sử được giữ nguyên để có thể chuyển hoặc phục hồi sau.

Nguồn: [Mô hình vận hành](contracts/business/single-owner-shop.md),
[API cho shop một chủ — mục 3, 4](contracts/api-single-owner-shop.md),
[Bản ghi tạm ngừng seller](history/changes/seller-role-disabled-2026-10-23.md),
[Plan giai đoạn 1](history/plan-single-owner-shop.md),
[Quy tắc nghiệp vụ](../000-foundation/contracts/rule-business.md).

**Why this priority**: Đây là nền của mọi thay đổi còn lại trong mảng: quyền, giá, seed và
giao diện đều bám vào mô hình hai role.

**Independent Test**: Chạy các test có sẵn quanh role/seller (xem `tasks.md` Phase 3) và gọi
thử mọi method vào `/api/v1/sellers/*` với guest, `USER`, `ADMIN`; kiểm tra tạo/sửa account
với `roleCode: SELLER`.

**Acceptance Scenarios**:

1. **Given** bất kỳ request nào (mọi method, mọi role, kể cả guest) vào `/api/v1/sellers` hoặc
   đường con, **When** request tới backend, **Then** nhận `410 Gone` với envelope
   `errorCode: FEATURE_RETIRED`, không có đọc/ghi seller và không có nhánh bỏ qua cho admin
   (`FR-001`).
2. **Given** admin tạo hoặc cập nhật account với `roleCode` là `SELLER` hoặc chuỗi tuỳ ý,
   **When** request tới `AccountService`, **Then** bị từ chối `400 VALIDATION_ERROR` và không
   tự tạo role mới trong DB (`FR-002`).
3. **Given** `GET /admin/roles`, **When** gọi, **Then** chỉ trả `USER` và `ADMIN` (`FR-003`).
4. **Given** account có `role_id` trỏ tới `SELLER` lịch sử, **When** đăng nhập, refresh hoặc
   gọi API có guard, **Then** quyền hiệu lực là `USER`; chỉ role `ADMIN` được lưu rõ ràng mới
   có quyền admin; token cũ không giữ quyền cao hơn vì guard đọc account/role từ session
   trong DB (`FR-004`).
5. **Given** admin thử mua hàng bằng API cá nhân, **When** tính giá, **Then** áp chính sách giá
   `USER`, không có ưu đãi seller và không miễn thanh toán (`FR-005`).
6. **Given** đăng ký công khai, **When** gọi `POST /auth/register`, **Then** account mới luôn
   là `USER`; request không có trường chọn role (`FR-006`).

**Phần còn mở (chưa làm theo plan)**: chặn tự nâng quyền được kiểm chứng đầy đủ ở register,
bảo vệ admin hoạt động cuối cùng (kể cả request đồng thời), rà guard của analytics — xem US6.

---

### User Story 2 - Dịch vụ Bán tài khoản TikTok (Priority: P1)
Là khách, tôi muốn xem các tài khoản TikTok đang bán dưới dạng lưới (mỗi ô là một tài khoản
cụ thể), thấy ảnh preview (screenshot profile, stats, sample videos), thông tin kênh 
(follower count, video count, niche, engagement rate) và rating từ người mua trước để 
quyết định mua account nào; là chủ shop, tôi muốn upload ảnh và nhập metadata công khai 
cho từng account; sau khi mua, tôi muốn đánh giá chất lượng account đã mua.
Nguồn: [REQ-01..03](contracts/business/single-owner-shop.md) (cập nhật 03/12/2026 và 05/12/2026),
[Kho của shop](contracts/api-single-owner-shop.md).
**Why this priority**: Đây là dịch vụ CHÍNH theo yêu cầu khách hàng 03/12/2026 
(REQ-01: hai dịch vụ là Bán tài khoản TikTok và Buff tương tác). Phải ưu tiên 
hơn Buff vì khách hàng ghi rõ "tập trung bán các sản phẩm như acc tiktok".
**Independent Test**: 
1. Gọi `GET /v1/listings?productId=...` (thay `GET /v1/products/:productId/inventory-items`, spec 008) với productId hợp lệ
2. Verify response trả list items với previewImages, publicMetadata, rating
3. Admin upload ảnh qua `POST /v1/admin/inventory-items/:id/images`
4. User mua account, sau đó POST review qua `/v1/reviews`
5. Verify rating aggregate xuất hiện trên inventory item
**Acceptance Scenarios**:
1. **Given** product "Tài khoản TikTok 10K follower" có 20 inventory items AVAILABLE,
   **When** khách gọi `GET /v1/listings?productId=...&page=1&pageSize=20` (thay `GET /v1/products/:productId/inventory-items`, spec 008),
   **Then** API trả 20 items, mỗi item có:
   - `previewImages: string[]` (ít nhất 1 ảnh)
   - `publicMetadata: { followerCount, videoCount, niche, engagementRate, ... }`
   - `rating?: { average: number, count: number }` (nếu đã có review)
   - Không trả `encryptedPayload` hay `metadata` nội bộ
   (`FR-007 enhanced`, `FR-008 enhanced`, `FR-009`)
2. **Given** admin tạo inventory item mới,
   **When** gọi `POST /v1/admin/inventory-items` với body gồm 
   `productId`, `price`, `payload` (credentials), `previewImages`, `publicMetadata`,
   **Then** validation yêu cầu:
   - `previewImages` không rỗng, mỗi URL hợp lệ
   - `publicMetadata` có các field bắt buộc: followerCount (>= 0), 
     videoCount (>= 0), niche (non-empty string)
   - Backend mã hóa `payload`, lưu `previewImages` và `publicMetadata` không mã hóa
   (`FR-030`)
3. **Given** admin có inventory item đã tạo,
   **When** upload ảnh qua `POST /v1/admin/inventory-items/:id/images` 
   (multipart/form-data),
   **Then** ảnh được validate (format jpg/png/webp, size < 5MB), 
   resize về max 1200x1200px, upload lên storage, URL được append vào 
   `previewImages` array của item
   (`FR-031`)
4. **Given** user đã mua inventory item (order status = COMPLETED),
   **When** gọi `POST /v1/reviews` với 
   `{ orderItemId, rating: 1-5, comment?: string }`,
   **Then** validation kiểm tra:
   - OrderItem thuộc account đăng nhập
   - Order đã COMPLETED
   - OrderItem chưa được review (UNIQUE constraint)
   - Tạo ProductReview, cập nhật rating aggregate của InventoryItem
   (`FR-032`)
5. **Given** inventory item có 3 reviews (5 sao, 4 sao, 5 sao),
   **When** gọi `GET /v1/listings` hoặc `GET /v1/listings/:inventoryItemId` (thay `GET /v1/products/:id/inventory-items`, spec 008),
   **Then** item đó có `rating: { average: 4.7, count: 3 }`
   (`FR-033`)
6. **Given** user chưa mua inventory item hoặc order chưa COMPLETED,
   **When** cố review,
   **Then** API trả 404 NOT_FOUND (nếu không tìm thấy order item thuộc user) 
   hoặc 400 BAD_REQUEST (nếu order chưa completed)
   (`FR-034`)
**Hiện trạng mã nguồn, đối chiếu 09/12/2026**

- `InventoryItem` đã khai báo `previewImages` và `publicMetadata` riêng, cùng payload được mã hóa. [InventoryItem](../../src/modules/inventory/entities/inventory-item.entity.ts)
- Catalog có list/detail sản phẩm. Controller còn thiếu route list theo từng inventory item cho người mua. [CatalogController](../../src/modules/catalog/controllers/catalog.controller.ts)
- Commerce đã có entity và controller cho review. [ProductReview](../../src/modules/commerce/entities/product-review.entity.ts) · [ProductReviewController](../../src/modules/commerce/controllers/product-review.controller.ts)
**Phần còn mở - cần chốt trước implement**:
- Storage service cho preview images (AWS S3, Cloudflare R2, local MinIO, hoặc folder tĩnh?)
- CDN URL structure cho images
- Image optimization pipeline (resize on upload hay lazy?)
- Pagination default cho inventory items list (20, 50, 100?)
- Review moderation (admin có thể xóa review spam không?)

---

### User Story 3 - Dịch vụ Buff tương tác (Priority: P1)

Là khách đăng nhập MMO, tôi muốn gửi mã mời game cùng số tài khoản hỗ trợ cho một campaign
đang chạy, xem giá theo số lượng, theo dõi và huỷ yêu cầu của mình; là chủ shop, tôi muốn tạo
campaign, kích hoạt/tạm dừng/kết thúc/đóng và đổi trạng thái xử lý từng yêu cầu. Tên gọi cũ
*Chung Sức* được refactor thành *Buff tương tác* (giữ route `/v1/campaigns` để tương thích).

Nguồn: [Buff tương tác — User Story và Business Rule](contracts/business/buff-tuong-tac.md)
(US-CS-01..05, US-CS-ADM-01..04, BR-CS-01..16),
[API — nhóm campaign](contracts/api-single-owner-shop.md).

**Why this priority**: Là dịch vụ thứ hai theo REQ-01 và là luồng duy nhất vẫn dùng Price
Engine sau khi tháo seller.

**Independent Test**: Chạy `tests/buff-tuong-tac/campaign.spec.ts` (mục “Admin processing
requests” cho `PATCH /v1/campaigns/requests/:requestId/status`) và test Price Engine.

**Acceptance Scenarios**:

1. **Given** campaign `ACTIVE` còn trong thời gian, **When** khách gửi mã hợp lệ (bỏ khoảng trắng
   hai đầu, không rỗng, tối đa 100 ký tự) và số lượng nguyên trong `[1, targetQuantity]`,
   **Then** tạo yêu cầu `PENDING` với `unitPrice` backend tính; chưa tạo order, chưa trừ/giữ ví,
   chưa gọi tools (`BR-CS-03..05`, `BR-CS-09`, `BR-CS-10`, `FR-010`).
2. **Given** hai account gửi cùng mã khi một yêu cầu đang mở (`PENDING/CHECKING/PROCESSING`)
   trong cùng campaign, **When** gửi, **Then** chỉ một yêu cầu được lưu; chống trùng ở DB
   bằng unique index (`BR-CS-07`, `BR-CS-08`, `FR-011`).
3. **Given** khách A và yêu cầu của khách B, **When** A xem/huỷ, **Then** bị từ chối; chỉ huỷ khi
   còn `PENDING` và bằng cập nhật có điều kiện (`BR-CS-11`, `BR-CS-12`, `FR-012`).
4. **Given** admin đổi trạng thái yêu cầu sai luồng, **When** gọi API, **Then** trả `409
   REQUEST_STATUS_TRANSITION_NOT_ALLOWED`; mỗi lần đổi lưu người đổi, thời điểm, ghi chú
   (`BR-CS-16`, `FR-013`).
5. **Given** mã mời, **When** lưu và trả về, **Then** lưu mã hoá + hash có khoá để tra trùng, API
   chỉ trả mã đã che (`BR-CS-13`, `FR-014`).
6. **Given** báo giá, **When** khách gọi API báo giá, **Then** account lấy từ phiên;
   `accountId` client gửi bị bỏ qua; `sellerCode` bị validation từ chối (`FR-015`).
7. **Given** dịch vụ có `rate = 0.0275` USD, tỷ giá 26.000, hoa hồng 50%, **When** admin tạo gói
   từ dịch vụ đó, **Then** giá bán là 1.073 ₫ / 1.000 lượt; khách chưa đăng nhập thấy giá này
   ở `GET /campaigns/active` (`BR-BT-21`, `BR-BT-25`, `FR-031`).
8. **Given** admin đổi hoa hồng, **When** lưu, **Then** mọi gói được tính lại giá ngay; gói có
   dịch vụ không còn bán thì giữ giá cũ và được liệt kê cho admin (`BR-BT-23`, `FR-031`).

**Phần còn mở**: kiểm tra mã trong game, giao tools/worker, số lượt thành công, quyết toán
tiền và xử lý lỗi/thành công một phần (`US-CS-NEXT-01..04`) — chưa triển khai.

---

### User Story 4 - Tách biệt mã giảm giá, mã mời game và giới thiệu Hoàn Phí 247 (Priority: P1)

Là chủ dự án, tôi cần bốn loại “mã” không bị nhầm với nhau: mã voucher/giảm giá, mã mời game
của Buff tương tác, kết nối/referral Hoàn Phí 247 theo từng khách, và mã seller (đã tạm ngừng).

Nguồn: [Nghiệp vụ Buff tương tác — mục 2](contracts/business/buff-tuong-tac.md),
[API — Tích hợp khác](contracts/api-single-owner-shop.md),
[Plan — Quyết định và giới hạn](history/plan-single-owner-shop.md),
[Nghiên cứu Hoàn Phí 247](history/research/hoanphi247-workflow-2026-10-23.md).

**Why this priority**: Gỡ seller có nguy cơ xoá nhầm voucher, mã mời hoặc cashback referral
đang dùng đúng nghiệp vụ.

**Independent Test**: Rà `src/modules/coupons/`, `src/modules/buff-tuong-tac/`,
`src/modules/cashback/` và xác nhận không module nào đọc `SellerReferralCode`.

**Acceptance Scenarios**:

1. **Given** yêu cầu Buff tương tác với mã mời game, **When** hệ thống xử lý, **Then** mã mời không
   bị coi là voucher, mã seller hay mã giới thiệu Hoàn Phí (`FR-016`).
2. **Given** ngừng seller, **When** rà route, **Then** `/cashback/referrals` và kết nối Hoàn Phí
   theo từng account vẫn giữ nguyên; không cần `SELLER` để liên kết provider (`FR-017`).
3. **Given** voucher cũ chỉ áp dụng `SELLER` (hoặc danh sách đối tượng không có `USER`), **When**
   khách áp mã, **Then** voucher không áp dụng cho khách; danh sách có `USER` vẫn hiệu lực
   (`FR-018`).

---

### User Story 5 - Giá và thanh toán không còn ưu đãi seller; nạp tiền ví qua SePay (Priority: P2)

Là khách, tôi muốn giá do backend tính, không nhận ưu đãi seller; là khách/chủ shop, tôi muốn
nạp tiền ví qua SePay một cách an toàn, không cộng trùng và truy vết được.

Nguồn: [API — Checkout, giá và tiền](contracts/api-single-owner-shop.md),
[Plan giai đoạn 2](history/plan-single-owner-shop.md),
[Nạp tiền ví qua SePay](contracts/business/sepay-deposit.md) (DEP-01..09),
[Bản ghi SePay](history/changes/sepay-deposit-2026-10-23.md),
[Hợp đồng API nạp ví](../002-shopping-commerce-finance/contracts/finance/sepay-deposit-api.md).

**Why this priority**: Quyết định giá ảnh hưởng doanh thu; luồng nạp tiền ảnh hưởng tiền thật
nhưng đã có test tích hợp riêng.

**Independent Test**: Chạy `src/test/pricing/price-engine.service.spec.ts` và test checkout;
với SePay chạy `deposit.integration.spec.ts` trên PostgreSQL thật (`TEST_DATABASE_URL`).

**Acceptance Scenarios**:

1. **Given** Price Engine, **When** tính giá, **Then** không còn nhánh `sellerCode`, repository
   `SellerReferralCode` hay giảm giá theo role seller (`FR-019`).
2. **Given** checkout, **When** gọi `POST /checkout`, **Then** giá tính từ giá từng tài khoản (`InventoryItem.price`) ở backend;
   không nhận giá cuối hay `sellerId/sellerCode` từ client; `Idempotency-Key` chống trừ tiền
   hai lần (`FR-020`).
3. **Given** giao dịch ngân hàng SePay gửi lặp hoặc song song, **When** webhook/sync xử lý,
   **Then** chỉ cộng ví một lần; sai số tiền/mã hoặc chuyển hai lần cùng mã chuyển `NEEDS_REVIEW`
   (`DEP-05..09`, `FR-021`).
4. **Given** ví và ledger, **When** đối soát, **Then** số dư bằng tổng ledger, ledger append-only
   (`FR-022`).

**Phần còn mở**: rà voucher có `SELLER`; so sánh snapshot giá Buff tương tác trước/sau; chưa kiểm chứng chuyển khoản tiền
thật và FE trên trình duyệt thật (theo bản ghi SePay).

---

### User Story 6 - Phân quyền quản trị và bảo vệ admin cuối cùng (Priority: P1)

Là chủ shop, tôi muốn không bao giờ mất quyền admin cuối cùng, chỉ admin vào được khu vực quản
trị, và tài khoản seller cũ không tự lên admin.

Nguồn: [API — Role và quyền](contracts/api-single-owner-shop.md),
[Plan giai đoạn 1 và 8](history/plan-single-owner-shop.md),
[Bản ghi tạm ngừng seller](history/changes/seller-role-disabled-2026-10-23.md).

**Why this priority**: Mất admin cuối là mất toàn quyền vận hành; analytics đang không có guard
cấp class là lỗ hổng truy cập đã được plan ghi nhận.

**Independent Test**: Test đồng thời khoá/xoá/hạ quyền admin cuối cùng; test RBAC trên
endpoint analytics (`tests/security/rbac.spec.ts`).

**Acceptance Scenarios**:

1. **Given** chỉ còn một admin hoạt động, **When** khoá, xoá hoặc đổi role (kể cả hai request
   đồng thời), **Then** bị từ chối và vẫn còn ít nhất một admin (`FR-023`).
2. **Given** guest/`USER`, **When** gọi API nhập kho hoặc quản trị, **Then** `401`/`403`; dữ liệu cá
   nhân kiểm tra chủ sở hữu (`FR-024`).
3. **Given** endpoint lợi nhuận/analytics quản trị, **When** gọi bởi non-admin, **Then** bị từ
   chối (`FR-025`).

**Hiện trạng**: `AccountService` chưa có kiểm tra admin cuối; `AnalyticsController` chưa khai
báo guard cấp class — **chưa làm**.

---

### User Story 7 - Chuyển dữ liệu seller có kiểm soát (Priority: P3)

Là chủ dự án, tôi muốn chuyển account seller cũ sang `USER` bằng migration mới, có backup,
đối soát và đường khôi phục, trước khi cân nhắc archive/drop bảng seller.

Nguồn: [Plan giai đoạn 3](history/plan-single-owner-shop.md),
[Plan giai đoạn 5 (kiểm tra và phát hành)](history/plan-single-owner-shop.md).

**Why this priority**: Không bắt buộc để shop vận hành đúng (plan cho phép giữ bảng lịch sử);
hiện chưa chạy migration/seed/SQL nào trên DB thật.

**Independent Test**: Chạy migration thử trên bản sao dữ liệu, so sánh số account, đơn, ledger,
số dư, tồn kho, yêu cầu Buff tương tác trước/sau.

**Acceptance Scenarios**:

1. **Given** account `SELLER` cũ, **When** chạy migration chuyển, **Then** giữ nguyên account ID,
   ví, đơn, liên kết cashback; chuyển sang `USER`; không bulk-promote sang `ADMIN` (`FR-026`).
2. **Given** session cũ, **When** migration xong, **Then** session bị thu hồi/làm mới để token cũ
   không mang quyền seller (`FR-027`).
3. **Given** `seller_profiles`, `seller_referral_codes`, `referral_clicks`, **When** bước đầu,
   **Then** giữ nguyên; chỉ đề xuất migration archive/drop riêng sau khi code không đọc/ghi và
   đã đối soát (`FR-028`).

---

### Edge Cases

- Account có `role_id` SELLER cũ: quyền hiệu lực `USER`, `/auth/me` tra role USER chính thức,
  không giả mạo ID; admin chủ động lưu form sửa thì chuyển role lưu thành `USER`.
- `PriceRule.applicableRoles` rỗng nghĩa áp dụng cho mọi người: không được xoá `SELLER` làm
  danh sách rỗng khi rule chỉ có `SELLER` (plan giai đoạn 2).
- Campaign tạm dừng/đóng không tự huỷ yêu cầu đã gửi; `checkAndUpdateStatuses()` chưa được gọi
  theo lịch nên `UPCOMING` không tự sang `ACTIVE`, nhưng `findActive/joinCampaign` kiểm tra
  thời gian thực tế.
- Mã mời đã `CANCELLED/FAILED` được gửi lại vì không còn yêu cầu mở.
- Khách chuyển khoản SePay hai lần cùng mã, sau hạn, sai số tiền: xử lý theo `DEP-05..07`.
- Seed chưa chạy trên DB thật: cần kiểm tra runtime trước khi dùng dữ liệu thật.
- Trang FE `SellerDashboardPage` không còn tồn tại trong repo FE; link trong bản copy đã chuyển
  thành chú thích “file không còn trong repo”.

## Requirements *(mandatory)*

### Functional Requirements

Đã triển khai (theo [bản ghi thay đổi](history/changes/seller-role-disabled-2026-10-23.md) và
source) — đánh dấu **[Đã làm]**; chưa làm — **[Còn mở]**.

- **FR-001** **[Đã làm]**: Namespace `/api/v1/sellers` PHẢI trả `410 FEATURE_RETIRED` cho mọi
  method, không gọi service/repository seller, không xuất hiện trong Swagger.
  [API mục 3](contracts/api-single-owner-shop.md).
- **FR-002** **[Đã làm]**: Tạo/sửa account CHỈ nhận `USER`/`ADMIN` (DTO và service); chuỗi khác
  bị từ chối, không tự tạo role. [API mục 4](contracts/api-single-owner-shop.md).
- **FR-003** **[Đã làm]**: `GET /admin/roles` chỉ công bố `USER`/`ADMIN`.
- **FR-004** **[Đã làm]**: Quyền hiệu lực: chỉ `ADMIN` lưu rõ ràng có quyền admin, mọi giá trị
  khác là `USER`; guard đọc role từ session trong DB.
- **FR-005** **[Đã làm]**: Admin mua hàng áp chính sách giá `USER`.
- **FR-006** **[Đã làm, cần kiểm thử]**: Đăng ký công khai không nhận `roleCode`; account mới là
  `USER`. [NEEDS CLARIFICATION: plan còn để mục “chặn tự nâng quyền ở register” là chưa làm
  dù `RegisterDto` không có trường role — cần test xác nhận request thừa trường `roleCode`
  bị bỏ hoặc từ chối.]
- **FR-007** **[Còn mở]**: Trang Bán tài khoản TikTok hiển thị lưới, mỗi ô một tài khoản cụ thể.
  [NEEDS CLARIFICATION: thông tin công khai trên mỗi ô và quy trình bàn giao chưa chốt.]
- **FR-008** **[Còn mở]**: Chủ shop tải ảnh cho từng tài khoản TikTok; hiện chỉ có `imageUrls`
  cấp sản phẩm. [NEEDS CLARIFICATION: yêu cầu về ảnh (số lượng, dung lượng, nơi lưu).]
- **FR-009** **[Đã làm]**: Nhập kho một item mỗi request; payload mã hoá, không lộ ở
  response/list/audit.
- **FR-010..FR-014** **[Đã làm]**: Luồng Buff tương tác theo `BR-CS-01..16`: gửi yêu cầu
  `PENDING`, chống trùng mã mở ở DB, quyền sở hữu, huỷ có điều kiện, chuyển trạng thái admin,
  mã mời mã hoá + che. [Buff tương tác](contracts/business/buff-tuong-tac.md).
- **FR-015** **[Đã làm]**: API báo giá lấy account từ phiên; `sellerCode` bị từ chối.
- **FR-016** **[Đã làm]**: Mã mời game, voucher, mã seller, referral Hoàn Phí là bốn khái
  niệm tách biệt.
- **FR-017** **[Đã làm]**: Giữ cashback/Hoàn Phí 247 theo từng account, độc lập `SELLER`.
- **FR-018** **[Đã làm]**: Voucher chỉ áp dụng `SELLER` không áp dụng cho khách.
- **FR-019** **[Đã làm]**: Price Engine không còn mã/nhánh seller. Shop không dùng tier giá
  (`PriceTier`, `PriceRule`): bán TikTok tính từ giá từng tài khoản, Buff sẽ tự tính giá ở K5
  ([quyết định 16/12/2026](history/changes/price-tier-removed-2026-12-16.md)).
- **FR-020** **[Đã làm / giữ nguyên]**: Checkout tính giá từ giá từng tài khoản ở backend, idempotency.
- **FR-021..FR-022** **[Đã làm]**: Nạp ví SePay theo `DEP-01..09` và bất biến chống sai tiền.
  [SePay](contracts/business/sepay-deposit.md).
- **FR-023** **[Còn mở]**: Bảo vệ admin hoạt động cuối cùng khi khoá/xoá/đổi role, kể cả đồng thời.
- **FR-024** **[Đã làm một phần]**: Guest/`USER` không nhập kho hay quản trị.
- **FR-025** **[Còn mở]**: Rà và thêm guard cho API analytics/lợi nhuận quản trị.
- **FR-026..FR-028** **[Còn mở]**: Migration chuyển dữ liệu seller, thu hồi session, archive/drop
  riêng; kiểm kê DB chỉ đọc trước khi làm.
- **FR-029** **[Còn mở]**: Dọn frontend: gỡ `sellersAPI`, kiểu seller; form/filter account chỉ
  `USER`/`ADMIN`; bỏ nhãn seller trong luồng shop.
- **FR-031** **[Đã làm, chưa thử trên DB thật]**: Giá bán Buff tương tác = giá nhập nhà cung cấp ×
  tỷ giá × (1 + % hoa hồng), admin cấu hình tỷ giá và hoa hồng, tự cập nhật mỗi giờ; API
  công khai trả `pricePerThousand` (`BR-BT-21..25`).
- **FR-030** **[Còn mở]**: Chốt chính sách tính tiền Buff tương tác và gọi tools. Đã chốt giá
  (FR-031); còn trừ ví khi đặt và hoàn tiền khi lỗi.
  Luồng automation cũ (pay request bằng ví rồi gửi tools) đã gỡ ngày 2026-12-13; chính sách
  chỉ còn bám theo Buff tương tác, xem [mục 7](contracts/business/buff-tuong-tac.md).

### Key Entities

- **Account / Role / AuthSession**: `src/modules/identity/entities/`; chỉ `USER` và `ADMIN` là
  role hỗ trợ (`src/common/auth/account-role.ts`).
- **SellerProfile / SellerReferralCode / ReferralClick**: `src/modules/sellers/entities/`; chỉ
  giữ lịch sử, không phục vụ API.
- **BuffCampaign / BuffRequest**: `src/modules/buff-tuong-tac/entities/`; request là
  “yêu cầu buff” với `unitPrice` chụp lại. Giá bán của gói nằm ở `basePrice` của sản phẩm ẩn
  `buff-<slug>`.
- **SystemSetting `settings.buff_pricing`**: `{ usdToVnd, commissionPercent }` dùng tính giá buff.
- **Product (Kho) / InventoryItem**: nguồn của dịch vụ Bán tài khoản TikTok.
- **PaymentTransaction / payment_webhook_events / WalletTransaction**: luồng nạp ví SePay.
- **CashbackConnection**: kết nối Hoàn Phí 247 theo từng account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% method trên `/api/v1/sellers/*` trả `410 FEATURE_RETIRED` cho guest, `USER`,
  `ADMIN` (đã có test trong `src/modules/sellers/controllers/sellers.controller.spec.ts`).
- **SC-002**: 0 đường tạo/gán role `SELLER` mới qua API hoặc seed.
- **SC-003**: Hai tài khoản TikTok khác nhau luôn hiện ở hai ô riêng, mỗi ô đúng ảnh của nó
  (`REQ-02`, `REQ-03`) — chưa đạt.
- **SC-004**: Hai request đồng thời cùng mã mời chỉ lưu một yêu cầu mở.
- **SC-005**: Một giao dịch ngân hàng SePay chỉ được cộng ví đúng một lần (đã có integration
  test, 21 test đạt theo bản ghi 23/10/2026).
- **SC-006**: Luôn còn ít nhất một admin hoạt động sau mọi thao tác khoá/xoá/đổi role — chưa đạt.
- **SC-007**: Sau migration thử, số account, đơn, ledger, số dư, tồn kho, yêu cầu Buff tương tác
  không đổi ngoài mapping đã định — chưa thực hiện.
- **SC-008**: `npm run build`, `npm run lint`, `npm test -- --runInBand` đạt cho BE; FE
  `npm run lint` hiện còn lỗi cũ (14 lỗi, 1 cảnh báo theo bản ghi 23/10/2026).
