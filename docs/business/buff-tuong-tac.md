# Buff Tương Tác — User Story và Business Rule

Ngày tổng hợp: **23/10/2026** (cập nhật naming: **05/12/2026**, **refactor nghiệp vụ: 06/12/2026**, **API integration: 07/12/2026**). Phạm vi: dịch vụ **Buff tương tác** (Social Engagement Boosting Service).

**Buff tương tác là dịch vụ tăng tương tác cho tài khoản mạng xã hội của khách hàng thông qua API bên thứ ba (tangtuongtacviet.com).** Khách có tài khoản mạng xã hội (TikTok, Facebook, Instagram, YouTube, Twitter) cần tăng tương tác (view, like, follow, comment, share) → Gửi yêu cầu buff qua hệ thống → Shop xử lý qua API tangtuongtacviet.com → Khách nhận được tương tác tăng lên.

Chủ shop vận hành bằng ADMIN; khách dùng tài khoản MMO với quyền USER. Dịch vụ Buff tương tác và Bán sản phẩm TikTok là hai nghiệp vụ riêng biệt.

---

## 1. Cách Đọc Tài Liệu

- **User Story:** nhu cầu của một người sử dụng, viết theo mẫu "Là …, tôi muốn …, để …".
- **Business Rule:** điều kiện nghiệp vụ bắt buộc hoặc giới hạn của một thao tác.
- **Tiêu chí chấp nhận:** tình huống quan sát được để xác định tính năng có đáp ứng nhu cầu hay không.
- **Có code:** đã đối chiếu source; không đồng nghĩa đã kiểm thử trên DB hoặc production.
- **Dự kiến / cần chốt:** hướng xử lý chưa được triển khai hoặc chưa đủ căn cứ để coi là quyết định nghiệp vụ cuối cùng.

---

## 2. Đối Tượng và Thuật Ngữ

| Đối tượng | Hiểu đơn giản | Đối chiếu Code |
| --- | --- | --- |
| **Khách / USER** | Người đăng nhập MMO, gửi yêu cầu buff cho tài khoản mạng xã hội của mình | `BuffTuongTacController.createBuffRequest`, `listMyRequests` |
| **Chủ shop / ADMIN** | Người tạo, cấu hình và quản lý campaign buff | `BuffTuongTacController.createCampaign`, các endpoint lifecycle |
| **Campaign — chiến dịch buff** | Một gói dịch vụ buff (ví dụ: "Buff 1000 View TikTok", "Buff 100 Follow Facebook"), gắn với platform, loại buff, giá và thời gian | `BuffCampaign` entity |
| **Loại buff (Buff Type)** | Loại tương tác cần tăng: VIEW, LIKE, FOLLOW, COMMENT, SHARE | `BuffType` enum |
| **Platform — Nền tảng** | Nền tảng mạng xã hội: TikTok, Facebook, Instagram, YouTube, Twitter | Được xác định qua service category từ API |
| **Yêu cầu buff (Buff Request)** | Một lần khách gửi yêu cầu: target account (username/URL) + platform + loại buff + số lượng + giá | `BuffRequest` entity (trước đây là `BuffParticipant`) |
| **Target Account** | Tài khoản mạng xã hội của khách cần buff, có thể là username (@username) hoặc URL profile/post/video | `targetAccount` field (trước đây là `inviteCode`) |
| **Số lượt buff (Quantity)** | Số lượt tương tác khách yêu cầu (ví dụ: 100 view, 50 like, 20 follow) | `requestedQuantity` field |
| **Lượt hoàn thành** | Số lượt buff thực tế đã thành công | `completedQuantity` field |
| **Lượt thất bại** | Số lượt buff thất bại | `failedQuantity` field |
| **External API** | API tangtuongtacviet.com dùng để thực hiện buff tương tác | Integration với API key |
| **External Order ID** | ID order từ tangtuongtacviet.com để tracking | `externalOrderId` field |
| **Season — mùa/sự kiện** | Nhóm sự kiện hoặc bối cảnh giá; campaign có thể không gắn season | `BuffCampaign.seasonId` |

Nguồn controller/service: `BuffTuongTacController`, `BuffTuongTacService`.

---

## 3. Luồng đặt buff

1. Admin cấu hình nền tảng và mã dịch vụ của Tăng Tương Tác Việt. Backend kiểm tra mã, loại và giới hạn khi lưu gói.
2. Khách chọn một gói đang chạy. Gói thường nhận link và số lượt. Gói bình luận tự nhập nhận link và danh sách câu, mỗi câu một dòng.
3. Backend kiểm tra giới hạn, tính giá, mã hóa dữ liệu và lưu yêu cầu ở `PENDING`. Khách đặt thêm gói bằng một yêu cầu riêng.
4. Worker chuyển yêu cầu sang `CHECKING` và gửi đơn. Khi có mã đơn ngoài, yêu cầu chuyển sang `PROCESSING`. Hệ thống hỏi tiến độ mỗi 30 giây.

## 4. User Stories

### 4.1. User Stories — Khách Hàng

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-BT-01** | Là khách, tôi muốn xem các campaign buff đang chạy để chọn gói phù hợp với platform và loại buff tôi cần | Danh sách gồm campaign `ACTIVE`, trong thời gian, hiển thị platform (TikTok/Facebook/Instagram/YouTube/Twitter), loại buff (VIEW/LIKE/FOLLOW/COMMENT/SHARE), giá, thời hạn | ✅ Có (endpoint `findActive`) |
| **US-BT-02** | Khách gửi yêu cầu sau khi chọn gói | Nhập link và số lượt, hoặc link và danh sách câu bình luận | Có code |
| **US-BT-03** | Là khách, tôi muốn xem giá trước khi gửi yêu cầu | Backend tính giá qua PriceEngine; FE hiển thị đơn giá × số lượng | ✅ Có |
| **US-BT-04** | Là khách, tôi muốn xem danh sách request của mình với progress realtime | Chỉ xem request thuộc account; hiển thị trạng thái, progress (requested/completed/failed), external order ID | ✅ Có (cần cập nhật hiển thị progress) |
| **US-BT-05** | Là khách, tôi muốn hủy request chưa xử lý | Chỉ hủy khi `PENDING`; chuyển `CANCELLED` | ✅ Có |
| **US-BT-06** | Là khách, tôi muốn biết tài khoản của mình đã được buff bao nhiêu lượt | Hiển thị: requested / completed / failed | 🔧 Cần thêm fields và UI |

### 4.2. User Stories — Admin

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-BT-ADM-01** | Admin cấu hình gói | Lưu nền tảng và mã dịch vụ, kiểm tra loại và giới hạn bên nhà cung cấp | Có code |
| **US-BT-ADM-02** | Là admin, tôi muốn kích hoạt/tạm dừng/kết thúc campaign | Lifecycle: DRAFT → UPCOMING/ACTIVE → PAUSED → ENDED → CLOSED | ✅ Có |
| **US-BT-ADM-03** | Là admin, tôi muốn xem danh sách request trong campaign | Hiển thị target account (masked), account, platform, số lượng, trạng thái, progress, external order ID | ✅ Có (cần cập nhật format) |
| **US-BT-ADM-04** | Hệ thống tự gửi yêu cầu | Lưu mã đơn khi thành công. Giữ CHECKING khi cần đối soát | Có code |
| **US-BT-ADM-05** | Là admin, tôi muốn cập nhật trạng thái request thủ công khi cần | Chuyển trạng thái theo flow; lưu người đổi, thời gian, ghi chú | ✅ Có |
| **US-BT-ADM-06** | Là admin, tôi muốn xem balance tài khoản tangtuongtacviet.com | Gọi API endpoint `balance` để kiểm tra số dư còn lại | ⬜ Chưa có |

### 4.3. User Stories Cho Giai Đoạn Hoàn Thiện

| Mã | User Story | Điều Cần Xác Định |
| --- | --- | --- |
| **US-BT-NEXT-01** | Là admin, tôi muốn sync danh sách services từ tangtuongtacviet.com | Gọi API endpoint `services` để lấy danh sách services mới, cập nhật vào campaign config |
| **US-BT-NEXT-02** | Là khách, tôi muốn thanh toán và bị trừ tiền khi buff hoàn thành | Tạo order, giữ tiền, thanh toán theo kết quả thực tế |
| **US-BT-NEXT-03** | Là admin, tôi muốn validate target account tồn tại trước khi nhận request | Gọi platform API hoặc tangtuongtacviet.com để check |
| **US-BT-NEXT-04** | Là admin, tôi muốn request refill khi service hỗ trợ | Gọi API endpoint `refill` cho các service có `refill: true` |

---

## 5. Business Rules

| Mã | Quy Tắc Nghiệp Vụ | Bằng Chứng |
| --- | --- | --- |
| **BR-BT-01** | Shop là bên cung cấp dịch vụ. ADMIN quản lý campaign; USER gửi request | `@Roles(Role.ADMIN)`, `@Roles(Role.USER)` trong controller |
| **BR-BT-02** | Một campaign gắn một product, một platform và một loại buff (BuffType) | `BuffCampaign.productId`, `BuffCampaign.platform`, `BuffCampaign.buffType` |
| **BR-BT-03** | Chỉ nhận request mới khi campaign `ACTIVE` và trong thời gian | `findActive()`, `createBuffRequest()` validation |
| **BR-BT-04** | Khách gửi link HTTP(S) và thông tin theo loại dịch vụ | DTO đặt buff và cấu hình gói |
| **BR-BT-05** | Số lượt hoặc số câu bình luận nằm trong giới hạn | Dùng mức tối thiểu của dịch vụ và mức tối đa thấp hơn giữa shop và dịch vụ |
| **BR-BT-06** | `maxQuantityPerOrder` là giới hạn cho MỖI request, không phải tổng campaign | Comment trong entity |
| **BR-BT-07** | Một target account chỉ có một request đang xử lý trong cùng campaign | Unique index: `(campaignId, targetAccountHash)` where status IN ('PENDING','CHECKING','PROCESSING') |
| **BR-BT-08** | Request cạnh tranh phải bị chặn ở DB bằng unique constraint | Unique index + catch duplicate error |
| **BR-BT-09** | Backend tính lại giá khi nhận request; đơn giá > 0 và được lưu snapshot | `PriceEngine.calculatePrice()`, `unitPrice` field |
| **BR-BT-10** | Gửi request chỉ tạo `PENDING`, chưa tạo order, chưa trừ/giữ ví | `createBuffRequest()` không gọi payment |
| **BR-BT-11** | Khách chỉ xem/hủy request của mình | `accountId` lấy từ JWT, không từ client |
| **BR-BT-12** | Chỉ hủy khi còn `PENDING`; update có điều kiện | `cancelRequest()` với WHERE status = PENDING |
| **BR-BT-13** | Target account được hash để check trùng, lưu encrypted, API trả masked | `targetAccountHash`, `encryptedTarget`, masking logic |
| **BR-BT-14** | Giá tính theo account từ session; không nhận `accountId` từ client | Guard lấy `req.user.accountId` |
| **BR-BT-15** | Admin chuyển trạng thái request theo flow hợp lệ | `ADMIN_STATUS_TRANSITIONS` map |
| **BR-BT-16** | Mỗi lần đổi trạng thái lưu audit: người đổi, thời gian, ghi chú | `metadata.statusHistory` array |
| **BR-BT-17** | Worker chuyển yêu cầu PENDING sang CHECKING và gửi đơn một lần | Chuyển PROCESSING sau khi nhận mã đơn hợp lệ |
| **BR-BT-18** | BuffStatusPoller cập nhật progress định kỳ (mỗi 30s) cho request PROCESSING | Cron job query PROCESSING → call API `status` → update completed/failed quantities |
| **BR-BT-19** | External order ID từ tangtuongtacviet.com phải unique và không null khi status = PROCESSING | Partial unique index on `external_order_id` |
| **BR-BT-20** | Tools results (raw response từ API) được lưu vào jsonb để audit và debug | `toolsResults` field lưu full response từ tangtuongtacviet.com |

---

## 6. Chuyển Trạng Thái Campaign

| Từ | Activate | Pause | End | Close |
| --- | --- | --- | --- | --- |
| `DRAFT` | `UPCOMING` hoặc `ACTIVE` | ❌ | ❌ | `CLOSED` |
| `UPCOMING` | `ACTIVE` | `PAUSED` | `ENDED` | `CLOSED` |
| `ACTIVE` | ✅ (giữ nguyên) | `PAUSED` | `ENDED` | `CLOSED` |
| `PAUSED` | `ACTIVE` hoặc `UPCOMING` | ✅ (giữ nguyên) | `ENDED` | `CLOSED` |
| `ENDED` | ❌ | ❌ | ✅ (giữ nguyên) | `CLOSED` |
| `COMPLETED` | ❌ | ❌ | ❌ | `CLOSED` |
| `CLOSED` | ❌ | ❌ | ❌ | ✅ (giữ nguyên) |

---

## 7. Chuyển Trạng Thái Buff Request

### 7.1. Trạng Thái Có Thể

```typescript
enum RequestStatus {
  PENDING = 'PENDING',           // Chờ xử lý
  CHECKING = 'CHECKING',         // Đang gửi hoặc cần đối soát
  PROCESSING = 'PROCESSING',     // Đang buff (đã có external order ID)
  COMPLETED = 'COMPLETED',       // Hoàn thành (100% success)
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS', // Hoàn thành một phần
  FAILED = 'FAILED',             // Thất bại hoàn toàn
  CANCELLED = 'CANCELLED'        // Khách hủy
}
```

### 7.2. Chuyển Đổi Hợp Lệ (Tự động + Manual)

| Từ | Có Thể Chuyển Sang | Trigger |
| --- | --- | --- |
| `PENDING` | `CHECKING`, `PROCESSING`, `CANCELLED` (khách), `FAILED` | BuffWorker tự động → PROCESSING; Admin manual → CHECKING/FAILED |
| `CHECKING` | `PROCESSING`, `FAILED`, `CANCELLED` | Worker ghi mã đơn hoặc admin đối soát |
| `PROCESSING` | `COMPLETED`, `PARTIAL_SUCCESS`, `FAILED` | BuffStatusPoller tự động dựa trên API response |
| `COMPLETED` | ❌ (trạng thái cuối) | - |
| `PARTIAL_SUCCESS` | ❌ (trạng thái cuối) | - |
| `FAILED` | ❌ (trạng thái cuối) | - |
| `CANCELLED` | ❌ (trạng thái cuối) | - |

---

## 8. Tính Giá

**Giá do admin setup qua ProductVariant hoặc Season pricing**.

Quy trình:
1. Khách chọn số lượng → FE gọi API tính giá dự kiến
2. Backend dùng `PriceEngineService.calculatePrice()`
3. Giá tính theo: `productId`, `accountId`, `quantity`, `seasonId`
4. Khi tạo request, backend tính lại và snapshot `unitPrice` vào DB
5. Giá snapshot không đổi khi giá product thay đổi sau đó

**Không có ưu đãi seller** (seller role đã tạm ngừng).

---

## 9. Tích hợp Tăng Tương Tác Việt

Backend dùng `TANG_TUONG_TAC_API_URL` và `TANG_TUONG_TAC_API_KEY`. Mọi lời gọi dùng `POST` với `application/x-www-form-urlencoded`. `services` xác nhận mã, loại và giới hạn gói. `add` tạo đơn và `status` tra theo mã nhà cung cấp.

| Loại dịch vụ | Dữ liệu thêm vào `key`, `action=add`, `service` và `link` |
| --- | --- |
| `Default` | `quantity` là số lượt khách yêu cầu. |
| `Custom Comments` | `comments` là chuỗi mỗi câu một dòng. Backend dùng số câu để tính giá và kiểm tra giới hạn. |

`Package`, `Special` và `Special 1` chưa mở đặt. Từ chối rõ ràng chuyển yêu cầu sang `FAILED`. Nếu timeout, mất mạng hoặc thiếu mã đơn hợp lệ, yêu cầu giữ `CHECKING` để đối soát. Admin gắn mã đơn đã xác minh khi chuyển sang `PROCESSING`.

`Completed` ghi đủ số lượt đã đặt. `Partial` và `Canceled` dùng số lượt còn thiếu đã giới hạn về khoảng từ 0 đến số lượt đã đặt. Yêu cầu đang chạy giữ số lượt thất bại ở 0.

## 10. Kiểm tra dữ liệu đặt buff

Khách cung cấp link HTTP(S). Gói quyết định nền tảng, loại ô nhập và giới hạn số lượt. Mỗi câu bình luận phải có nội dung và nằm trên một dòng.

## 11. Glossary — Từ Vựng Chuẩn

### Thuật ngữ ĐÚNG (nên dùng):

| Tiếng Việt | Tiếng Anh | Giải thích |
|------------|-----------|------------|
| **Buff tương tác** | Interaction boosting / Social engagement boosting | Dịch vụ tăng tương tác cho tài khoản mạng xã hội |
| **Yêu cầu buff** | Buff request | Một lần khách gửi yêu cầu buff |
| **Tài khoản mạng xã hội** | Social media account / Target account | Tài khoản của khách trên TikTok/Facebook/Instagram/YouTube/Twitter cần buff |
| **Số lượt buff** | Buff quantity / Interaction count | Số lượt tương tác cần thực hiện (view, like, follow, comment, share) |
| **Loại buff** | Buff type | VIEW, LIKE, FOLLOW, COMMENT, SHARE |
| **Nền tảng** | Platform | TikTok, Facebook, Instagram, YouTube, Twitter |
| **Lượt hoàn thành** | Completed quantity | Số lượt buff thành công |
| **Lượt thất bại** | Failed quantity | Số lượt buff thất bại |
| **External API** | External API / Third-party API | API tangtuongtacviet.com |
| **External Order ID** | External order ID | ID order từ tangtuongtacviet.com |

### Thuật ngữ SAI (không nên dùng):

| Thuật ngữ sai | Tại sao sai | Thay bằng |
|---------------|-------------|-----------|
| ❌ Mã mời game | Không phải game, không phải mã mời | ✅ Tài khoản mạng xã hội (Target account) |
| ❌ Số tài khoản hỗ trợ | Không phải số tài khoản | ✅ Số lượt buff (Buff quantity) |
| ❌ Người tham gia (Participant) | Không có "tham gia" | ✅ Yêu cầu buff (Buff request) |
| ❌ Tiếp sức | Không rõ nghĩa | ✅ Buff tương tác |
| ❌ Chung sức | Legacy term, không rõ nghĩa | ✅ Buff tương tác |
| ❌ Tools | Mơ hồ | ✅ tangtuongtacviet.com API |

---

## 12. Phạm vi tiếp theo

Xác minh kiểu dữ liệu và chính sách giá trước khi mở `Package`, `Special` và `Special 1`. Tích hợp refill và thu tiền là các bước riêng.

## 13. Tài Liệu Tham Khảo

- [Tài liệu gốc Tăng Tương Tác Việt](../research/T%C4%83ng%20t%C6%B0%C6%A1ng%20t%C3%A1c%20.md)
- [API Integration Spec](../../specs/006-external-integrations/tangtuongtacviet-api-spec.md) — Chi tiết API tangtuongtacviet.com
- [Database Entities](../../specs/000-foundation/contracts/entities.md) — BuffRequest entity spec
- [API Contracts](../../specs/004-single-owner-shop/contracts/api/) — Buff endpoints
- [Architecture Diagrams](../../specs/004-single-owner-shop/architecture.md) — Sequence diagrams
- [Implementation Checklist](../../specs/004-single-owner-shop/REFACTOR_IMPLEMENTATION_CHECKLIST.md) — Tasks chi tiết

---

**Lịch sử cập nhật**:
- **23/10/2026**: Tổng hợp ban đầu
- **05/12/2026**: Cập nhật naming conventions
- **06/12/2026**: Refactor nghiệp vụ từ "mã mời game" sang "buff tương tác"
- **07/12/2026**: Thêm API integration spec chi tiết với tangtuongtacviet.com, platform-specific validation, glossary chuẩn
