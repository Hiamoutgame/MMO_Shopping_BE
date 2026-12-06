# Buff Tương Tác — User Story và Business Rule

Ngày tổng hợp: **23/10/2026** (cập nhật naming: **05/12/2026**, **refactor nghiệp vụ: 06/12/2026**). Phạm vi: dịch vụ **Buff tương tác** (Interaction Boosting Service).

**Buff tương tác là dịch vụ hỗ trợ tăng tương tác cho tài khoản TikTok của khách hàng thông qua tools/API bên thứ ba.** Khách có tài khoản TikTok cần tăng tương tác (view, like, follow, comment, share) → Gửi yêu cầu buff qua hệ thống → Shop xử lý qua tools → Khách nhận được tương tác tăng lên.

Chủ shop vận hành bằng ADMIN; khách dùng tài khoản MMO với quyền USER. Dịch vụ Buff tương tác và Bán tài khoản TikTok là hai nghiệp vụ riêng biệt.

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
| **Khách / USER** | Người đăng nhập MMO, gửi yêu cầu buff cho acc TikTok của mình | `BuffTuongTacController.createBuffRequest`, `listMyRequests` |
| **Chủ shop / ADMIN** | Người tạo, cấu hình và quản lý campaign buff | `BuffTuongTacController.createCampaign`, các endpoint lifecycle |
| **Campaign — chiến dịch** | Một gói dịch vụ buff (ví dụ: "Buff 1000 View TikTok", "Buff 100 Follow"), gắn với loại buff, giá và thời gian | `BuffCampaign` entity |
| **Loại buff (Buff Type)** | Loại tương tác cần tăng: VIEW, LIKE, FOLLOW, COMMENT, SHARE | `BuffType` enum |
| **Yêu cầu buff (Buff Request)** | Một lần khách gửi yêu cầu: target TikTok + số lượng + giá tại thời điểm gửi | `BuffRequest` entity (trước đây là `BuffParticipant`) |
| **Target TikTok** | Tài khoản TikTok của khách cần buff, có thể là username (@username) hoặc URL profile | `tiktokTarget` field |
| **Số lượt buff (Quantity)** | Số lượt tương tác khách yêu cầu (ví dụ: 100 view, 50 like) | `requestedQuantity` field |
| **Lượt hoàn thành** | Số lượt buff thực tế đã thành công | `completedQuantity` field |
| **Lượt thất bại** | Số lượt buff thất bại | `failedQuantity` field |
| **Tools / External API** | API/tools bên thứ ba dùng để thực hiện buff tương tác | Integration với API key |
| **Season — mùa/sự kiện** | Nhóm sự kiện hoặc bối cảnh giá; campaign có thể không gắn season | `BuffCampaign.seasonId` |

Nguồn controller/service: `BuffTuongTacController`, `BuffTuongTacService`.

---

## 3. Luồng Nghiệp Vụ Hiện Tại

### 3.1. Luồng Cơ Bản

```mermaid
flowchart LR
    A[Admin tạo Campaign Buff] --> B[Khách xem Campaign đang Active]
    B --> C[Khách nhập Target TikTok + Số lượng]
    C --> D[Backend kiểm tra và tính giá]
    D --> E[Tạo BuffRequest PENDING]
    E --> F[Admin xử lý: gọi Tools]
    F --> G[Cập nhật kết quả: Completed/Failed]
    G --> H[Khách xem progress và kết quả]
```

### 3.2. Chi Tiết Từng Bước

1. **Admin tạo campaign**: Chọn product, tên campaign, loại buff (VIEW/LIKE/FOLLOW/...), số lượng tối đa mỗi request, thời gian. Campaign mới ở `DRAFT`.

2. **Admin kích hoạt**: 
   - Chưa tới giờ bắt đầu → `UPCOMING`
   - Đang trong thời gian → `ACTIVE`

3. **Khách xem campaign đang chạy**: API trả danh sách campaign `ACTIVE` trong thời gian.

4. **Khách gửi yêu cầu buff**:
   - Nhập target TikTok (username hoặc URL)
   - Chọn số lượng buff (trong giới hạn `maxQuantityPerOrder`)
   - Xem giá dự kiến

5. **Backend xử lý yêu cầu**:
   - Validate target TikTok format
   - Kiểm tra không trùng target đang được xử lý
   - Tính giá qua PriceEngine
   - Lưu BuffRequest với status `PENDING`
   - Chưa tạo order, chưa trừ tiền

6. **Admin xử lý request**:
   - Xem danh sách BuffRequest trong campaign
   - Gọi tools/API bên thứ ba để thực hiện buff
   - Cập nhật progress: `CHECKING` → `PROCESSING` → `COMPLETED`/`FAILED`/`PARTIAL_SUCCESS`
   - Lưu `completedQuantity`, `failedQuantity`, `toolsResults`

7. **Khách theo dõi**:
   - Xem trạng thái request
   - Xem progress: requested vs completed vs failed
   - Có thể hủy request khi còn `PENDING`

---

## 4. User Stories

### 4.1. User Stories — Khách Hàng

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-BT-01** | Là khách, tôi muốn xem các campaign buff đang chạy để chọn gói phù hợp | Danh sách gồm campaign `ACTIVE`, trong thời gian, hiển thị loại buff, giá, thời hạn | ✅ Có (endpoint `findActive`) |
| **US-BT-02** | Là khách, tôi muốn gửi yêu cầu buff cho acc TikTok của mình | Input: target TikTok (username/@username/URL) + số lượng; validate format; tạo request `PENDING` | 🔧 Cần refactor (đang là `inviteCode`) |
| **US-BT-03** | Là khách, tôi muốn xem giá trước khi gửi yêu cầu | Backend tính giá qua PriceEngine; FE hiển thị đơn giá × số lượng | ✅ Có |
| **US-BT-04** | Là khách, tôi muốn xem danh sách request của mình | Chỉ xem request thuộc account; hiển thị trạng thái, progress (requested/completed/failed) | ✅ Có (cần cập nhật hiển thị progress) |
| **US-BT-05** | Là khách, tôi muốn hủy request chưa xử lý | Chỉ hủy khi `PENDING`; chuyển `CANCELLED` | ✅ Có |
| **US-BT-06** | Là khách, tôi muốn biết acc TikTok của mình đã được buff bao nhiêu lượt | Hiển thị: requested / completed / failed | 🔧 Cần thêm fields và UI |

### 4.2. User Stories — Admin

| Mã | User Story | Tiêu Chí Chấp Nhận | Hiện Trạng |
| --- | --- | --- | --- |
| **US-BT-ADM-01** | Là admin, tôi muốn tạo campaign buff | Input: product, tên, loại buff, `maxQuantityPerOrder`, thời gian; tạo `DRAFT` | 🔧 Cần thêm `buffType` |
| **US-BT-ADM-02** | Là admin, tôi muốn kích hoạt/tạm dừng/kết thúc campaign | Lifecycle: DRAFT → UPCOMING/ACTIVE → PAUSED → ENDED → CLOSED | ✅ Có |
| **US-BT-ADM-03** | Là admin, tôi muốn xem danh sách request trong campaign | Hiển thị target TikTok (masked), account, số lượng, trạng thái, progress | ✅ Có (cần cập nhật format) |
| **US-BT-ADM-04** | Là admin, tôi muốn xử lý request: gọi tools và cập nhật kết quả | Gọi API bên thứ ba; nhận kết quả; cập nhật `completedQuantity`, `failedQuantity`, `toolsResults` | ⬜ Chưa có (cần implement tools integration) |
| **US-BT-ADM-05** | Là admin, tôi muốn cập nhật trạng thái request thủ công | Chuyển trạng thái theo flow; lưu người đổi, thời gian, ghi chú | ✅ Có |

### 4.3. User Stories Cho Giai Đoạn Hoàn Thiện

| Mã | User Story | Điều Cần Xác Định |
| --- | --- | --- |
| **US-BT-NEXT-01** | Là admin, tôi muốn hệ thống tự động gọi tools khi có request mới | Webhook/polling, timeout, retry policy |
| **US-BT-NEXT-02** | Là khách, tôi muốn thanh toán và bị trừ tiền khi buff hoàn thành | Tạo order, giữ tiền, thanh toán theo kết quả thực tế |
| **US-BT-NEXT-03** | Là admin, tôi muốn validate acc TikTok tồn tại trước khi nhận request | Gọi TikTok API hoặc tools để check |

---

## 5. Business Rules

| Mã | Quy Tắc Nghiệp Vụ | Bằng Chứng |
| --- | --- | --- |
| **BR-BT-01** | Shop là bên cung cấp dịch vụ. ADMIN quản lý campaign; USER gửi request | `@Roles(Role.ADMIN)`, `@Roles(Role.USER)` trong controller |
| **BR-BT-02** | Một campaign gắn một product và một loại buff (BuffType) | `BuffCampaign.productId`, `BuffCampaign.buffType` |
| **BR-BT-03** | Chỉ nhận request mới khi campaign `ACTIVE` và trong thời gian | `findActive()`, `createBuffRequest()` validation |
| **BR-BT-04** | Target TikTok phải hợp lệ: username (có thể có @) hoặc URL TikTok | Validation regex trong DTO |
| **BR-BT-05** | Số lượng buff là số nguyên, tối thiểu 1, không vượt `maxQuantityPerOrder` | `@IsInt()`, `@Min(1)`, logic check |
| **BR-BT-06** | `maxQuantityPerOrder` là giới hạn cho MỖI request, không phải tổng campaign | Comment trong entity |
| **BR-BT-07** | Một target TikTok chỉ có một request đang xử lý trong cùng campaign | Unique index: `(campaignId, targetAccountHash)` where status IN ('PENDING','CHECKING','PROCESSING') |
| **BR-BT-08** | Request cạnh tranh phải bị chặn ở DB bằng unique constraint | Unique index + catch duplicate error |
| **BR-BT-09** | Backend tính lại giá khi nhận request; đơn giá > 0 và được lưu snapshot | `PriceEngine.calculatePrice()`, `unitPrice` field |
| **BR-BT-10** | Gửi request chỉ tạo `PENDING`, chưa tạo order, chưa trừ tiền | `createBuffRequest()` không gọi payment |
| **BR-BT-11** | Khách chỉ xem/hủy request của mình | `accountId` lấy từ JWT, không từ client |
| **BR-BT-12** | Chỉ hủy khi còn `PENDING`; update có điều kiện | `cancelRequest()` với WHERE status = PENDING |
| **BR-BT-13** | Target TikTok được hash để check trùng, lưu encrypted, API trả masked | `targetAccountHash`, `encryptedTarget`, masking logic |
| **BR-BT-14** | Giá tính theo account từ session; không nhận `accountId` từ client | Guard lấy `req.user.accountId` |
| **BR-BT-15** | Admin chuyển trạng thái request theo flow hợp lệ | `ADMIN_STATUS_TRANSITIONS` map |
| **BR-BT-16** | Mỗi lần đổi trạng thái lưu audit: người đổi, thời gian, ghi chú | `metadata.statusHistory` array |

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
  CHECKING = 'CHECKING',         // Đang kiểm tra target TikTok
  PROCESSING = 'PROCESSING',     // Đang buff
  COMPLETED = 'COMPLETED',       // Hoàn thành (100% success)
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS', // Hoàn thành một phần
  FAILED = 'FAILED',             // Thất bại hoàn toàn
  CANCELLED = 'CANCELLED'        // Khách hủy
}
```

### 7.2. Chuyển Đổi Hợp Lệ (Admin)

| Từ | Có Thể Chuyển Sang |
| --- | --- |
| `PENDING` | `CHECKING`, `PROCESSING`, `CANCELLED` (khách), `FAILED` |
| `CHECKING` | `PROCESSING`, `FAILED`, `CANCELLED` |
| `PROCESSING` | `COMPLETED`, `PARTIAL_SUCCESS`, `FAILED` |
| `COMPLETED` | ❌ (trạng thái cuối) |
| `PARTIAL_SUCCESS` | ❌ (trạng thái cuối) |
| `FAILED` | ❌ (trạng thái cuối) |
| `CANCELLED` | ❌ (trạng thái cuối) |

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

## 9. Tích Hợp Tools (Dự Kiến)

### 9.1. Flow Tích Hợp

```mermaid
sequenceDiagram
    participant Admin
    participant Backend
    participant Tools API
    participant Khách

    Admin->>Backend: Chọn request để xử lý
    Backend->>Backend: Chuyển status → CHECKING
    Backend->>Tools API: POST /api/buff (target, type, quantity, apiKey)
    Tools API-->>Backend: 200 OK (requestId)
    Backend->>Backend: Chuyển status → PROCESSING
    Backend->>Backend: Lưu externalRequestId
    
    loop Polling hoặc Webhook
        Tools API->>Backend: Progress update (completed: 50/100)
        Backend->>Backend: Cập nhật completedQuantity
    end
    
    Tools API->>Backend: Final result (completed: 95, failed: 5)
    Backend->>Backend: Chuyển status → PARTIAL_SUCCESS
    Backend->>Backend: Lưu toolsResults
    Khách->>Backend: GET /buff-requests/my
    Backend-->>Khách: Hiển thị progress
```

### 9.2. Config Tools

Lưu trong `IntegrationEndpoint` hoặc `SystemSetting`:
- API endpoint URL
- API key (encrypted)
- Timeout (ms)
- Retry policy

### 9.3. Request Format (Dự Kiến)

```json
{
  "target": "@username_tiktok" hoặc "https://www.tiktok.com/@username",
  "type": "VIEW" | "LIKE" | "FOLLOW" | "COMMENT" | "SHARE",
  "quantity": 100,
  "callbackUrl": "https://mmoshop.com/api/v1/webhooks/tools/callback"
}
```

### 9.4. Response Format (Dự Kiến)

```json
{
  "success": true,
  "requestId": "external-req-12345",
  "status": "PROCESSING",
  "progress": {
    "requested": 100,
    "completed": 0,
    "failed": 0
  },
  "estimatedCompletionTime": "2026-12-06T15:30:00Z"
}
```

---

## 10. Ranh Giới Hiện Tại

**Đã có**:
- ✅ Campaign lifecycle (tạo, kích hoạt, tạm dừng, kết thúc)
- ✅ Tạo request (nhưng đang dùng `inviteCode`, cần đổi thành `tiktokTarget`)
- ✅ Xem request của mình
- ✅ Hủy request
- ✅ Admin cập nhật trạng thái request thủ công

**Chưa có**:
- ⬜ Validation TikTok username/URL format
- ⬜ Tích hợp tools API để thực hiện buff
- ⬜ Tracking progress (completedQuantity, failedQuantity)
- ⬜ Thanh toán theo kết quả thực tế
- ⬜ Webhook/polling để nhận kết quả từ tools
- ⬜ Retry logic khi tools fail

---

## 11. Thuật Ngữ Chuẩn

### Nên Dùng ✅

| Tiếng Việt | Tiếng Anh |
| --- | --- |
| Buff tương tác | Interaction boosting |
| Yêu cầu buff | Buff request |
| Tài khoản TikTok | TikTok account / Target account |
| Số lượt buff | Buff quantity |
| Loại buff | Buff type |
| Lượt hoàn thành | Completed quantity |
| Lượt thất bại | Failed quantity |

### Không Nên Dùng ❌

| Thuật Ngữ Sai | Thay Bằng |
| --- | --- |
| Mã mời game | Username TikTok |
| Số tài khoản hỗ trợ | Số lượt buff |
| Người tham gia (Participant) | Yêu cầu buff (Request) |
| Tiếp sức | Buff tương tác |
| Chung sức | Buff tương tác |

---

**Lịch sử cập nhật**:
- 23/10/2026: Tổng hợp ban đầu (nghiệp vụ Chung Sức)
- 05/12/2026: Đổi tên thành Buff tương tác
- **06/12/2026: REFACTOR HOÀN TOÀN - Chuẩn hóa nghiệp vụ buff TikTok, loại bỏ "mã mời game"**

**Tham khảo**:
- [Plan Refactor Chi Tiết](../specs/004-single-owner-shop/REFACTOR_BUFF_TUONG_TAC.md)
- [Checklist Files Cần Refactor](../specs/004-single-owner-shop/BUFF_TUONG_TAC_FILES_CHECKLIST.md)
