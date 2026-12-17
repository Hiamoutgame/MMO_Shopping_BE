# Checklist: Files Liên Quan Đến Buff Tương Tác Cần Refactor

**Ngày tạo**: 2026-12-06  
**Mục đích**: Danh sách đầy đủ các files cần kiểm tra và cập nhật theo nghiệp vụ buff tương tác đúng

---

## 📋 Status Legend
- ✅ Đã kiểm tra, cần refactor
- ⬜ Chưa kiểm tra
- ❌ Không liên quan / không cần refactor
- 🔧 Đang refactor
- ✔️ Đã refactor xong

---

## 1. Documentation Files

### 1.1. Business Docs
- ✔️ `docs/business/buff-tuong-tac.md` - **ĐÃ VIẾT LẠI HOÀN TOÀN** (06/12/2026)
  - ✅ Đổi từ "mã mời game" → "target TikTok"
  - ✅ Cập nhật thuật ngữ: BuffRequest, requestedQuantity, completedQuantity
  - ✅ Thêm BuffType enum và tools integration docs

- ⬜ `specs/004-single-owner-shop/contracts/business/buff-tuong-tac.md` - **CẦN VIẾT LẠI**
  - Vấn đề: Vẫn còn thuật ngữ cũ
  - Cần: Sync với `docs/business/buff-tuong-tac.md` mới

### 1.2. API Docs
- ⬜ `docs/api/single-owner-shop.md` - Kiểm tra phần buff tương tác
- ⬜ `specs/004-single-owner-shop/contracts/api-single-owner-shop.md` - Kiểm tra API contracts

### 1.3. Spec & Planning Docs
- ⬜ `specs/004-single-owner-shop/spec.md` - User Story 3 về Buff tương tác
- ⬜ `specs/004-single-owner-shop/plan.md` - Planning docs
- ⬜ `specs/004-single-owner-shop/tasks.md` - Tasks related to buff

### 1.4. Database Docs
- ✅ `docs/database/entities.md` - Có mention `SupportCodeRequest` nhưng không rõ ràng
  - Cần: Làm rõ entities cho buff tương tác

---

## 2. Source Code Files

### 2.1. Entities
- ✅ `src/modules/buff-tuong-tac/entities/buff-campaign.entity.ts` - **CẦN REFACTOR**
  - Đổi: `targetQuantity` → `maxQuantityPerOrder`
  - Thêm: `buffType` enum

- ✅ `src/modules/buff-tuong-tac/entities/buff-participant.entity.ts` - **CẦN REFACTOR HOÀN TOÀN**
  - Đổi tên: `BuffParticipant` → `BuffRequest`
  - Đổi: `codeHash` → `targetAccountHash`
  - Đổi: `encryptedCode` → `encryptedTarget`
  - Đổi: `quantity` → `requestedQuantity`
  - Thêm: `completedQuantity`, `failedQuantity`, `toolsResults`

### 2.2. DTOs
- ✅ `src/modules/buff-tuong-tac/dto/campaign.dto.ts` - **CẦN REFACTOR**
  - `JoinCampaignDto` → `CreateBuffRequestDto`
  - Đổi: `inviteCode` → `tiktokTarget`
  - Thêm: validation TikTok username/URL
  - Thêm: optional `videoUrl`

### 2.3. Services
- ✅ `src/modules/buff-tuong-tac/services/buff-tuong-tac.service.ts` - **CẦN REFACTOR**
  - Method: `joinCampaign()` → `createBuffRequest()`
  - Logic: `assertCodeNotOpen()` → `assertTargetNotBeingProcessed()`
  - Thêm: `processBuffRequest()`, `updateBuffProgress()`, `completeBuffRequest()`

### 2.4. Controllers
- ⬜ `src/modules/buff-tuong-tac/controllers/buff-tuong-tac.controller.ts` - **CẦN REFACTOR**
  - Route: `POST /campaigns/:id/join` → `POST /campaigns/:id/buff-requests`
  - Route: `GET /campaigns/my-requests` → `GET /buff-requests/my`

### 2.5. Enums
- ❌ `src/modules/buff-tuong-tac/enums/campaign-status.enum.ts` - Giữ nguyên (không cần đổi)
- ✔️ `src/modules/buff-tuong-tac/enums/request-status.enum.ts` - **ĐÃ TẠO MỚI**
  - Đổi tên từ `participant-status.enum.ts`
  - Thêm PARTIAL_SUCCESS status
  - Export OPEN_REQUEST_STATUSES và ADMIN_STATUS_TRANSITIONS
- ✔️ `src/modules/buff-tuong-tac/enums/buff-type.enum.ts` - **ĐÃ TẠO MỚI**
  - VIEW, LIKE, FOLLOW, COMMENT, SHARE

### 2.6. Module
- ⬜ `src/modules/buff-tuong-tac/buff-tuong-tac.module.ts` - Cập nhật imports sau khi đổi tên entities

### 2.7. Seeds
- ⬜ `src/database/seeds/buff-tuong-tac-seed.service.ts` - Cập nhật seed data theo nghiệp vụ mới

---

## 3. Database Migration Files

### 3.1. Existing Migrations
- ⬜ Tìm migration tạo `chung_suc_campaigns` và `chung_suc_participants`
- ⬜ Kiểm tra có migration nào khác liên quan không

### 3.2. New Migration Needed
- ⬜ **TẠO MỚI**: `1787XXXXXXXXX-RefactorBuffTuongTacEntities.ts`
  - Rename table: `chung_suc_participants` → `buff_requests`
  - Rename columns
  - Add new columns
  - Update enum types

---

## 4. Test Files

### 4.1. Unit Tests
- ⬜ `tests/buff-tuong-tac/campaign.spec.ts` - **CẦN REFACTOR**
- ⬜ Tìm các test files khác liên quan

### 4.2. E2E Tests
- ⬜ `tests/e2e/buff-tuong-tac.e2e-spec.ts` (nếu có)

---

## 5. Frontend Files (cần sync với FE team)

### 5.1. Pages
- ⬜ `MMO_Shopping_FE/src/pages/chung-suc/JoinChungSucPage.tsx` - **CẦN REFACTOR**
  - Input: "Mã mời" → "Username TikTok hoặc URL"
  - Label: "Số tài khoản hỗ trợ" → "Số lượt buff"
  - Progress: Show requested vs completed vs failed

- ⬜ `MMO_Shopping_FE/src/pages/chung-suc/BuffCampaignsPage.tsx` (nếu còn tồn tại)

### 5.2. Components
- ⬜ Tìm các components liên quan đến buff tương tác

### 5.3. API Clients
- ⬜ API client calls đến `/v1/campaigns/*/join`
- ⬜ API client calls đến `/v1/campaigns/my-requests`

---

## 6. Configuration Files

### 6.1. Database Config
- ⬜ `src/database/data-source.ts` - Kiểm tra có hardcode gì không

### 6.2. Environment
- ⬜ `.env` / `.env.example` - Kiểm tra có env var nào liên quan không

---

## 7. Các File Khác Có Thể Liên Quan

### 7.1. README Files
- ⬜ `README_CHUNG_SUC.md` (nếu có) - Cần cập nhật
- ⬜ Root `README.md` - Kiểm tra có mention không

### 7.2. Swagger/OpenAPI
- ⬜ Swagger decorators trong controllers
- ⬜ OpenAPI schema files (nếu có)

### 7.3. Changelog
- ⬜ `CHANGELOG.md` - Ghi lại breaking changes

---

## 8. Grep Commands để Tìm Files

Các commands để tìm tất cả files có mention đến buff tương tác:

```bash
# Tìm "buff" và "tuong tac" trong code
rg -i "buff.?tuong.?tac|buff.?campaign|buff.?participant" --type ts --type typescript

# Tìm "invite code" và "mã mời"
rg -i "invite.?code|ma.?moi" --type ts --type md

# Tìm "chung_suc" trong database
rg -i "chung.?suc|chungsuc" --type ts --type sql

# Tìm entities
rg "BuffCampaign|BuffParticipant" --type ts

# Tìm trong migration files
find src/database/migrations -name "*.ts" -exec grep -l "chung_suc\|buff" {} \;
```

---

## 9. Quy Trình Refactor

### Step 1: Investigation (1-2 hours)
- [ ] Chạy tất cả grep commands ở trên
- [ ] List ra TẤT CẢ files có mention đến buff tương tác
- [ ] Phân loại: Critical / Important / Nice-to-have

### Step 2: Backup & Branch (30 mins)
- [ ] Backup database hiện tại
- [ ] Tạo feature branch: `refactor/buff-tuong-tac-semantic-fix`
- [ ] Document current state

### Step 3: Refactor Phase by Phase (3-5 days)
- [ ] Phase 1: Business Docs (1 day)
- [ ] Phase 2: Database Schema (1 day)
- [ ] Phase 3: Entities (0.5 day)
- [ ] Phase 4: DTOs (0.5 day)
- [ ] Phase 5: Services (1 day)
- [ ] Phase 6: Controllers & Routes (0.5 day)
- [ ] Phase 7: Tests (1 day)
- [ ] Phase 8: Frontend (coordinate with FE team)

### Step 4: Testing (2-3 days)
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] E2E tests pass
- [ ] Manual testing

### Step 5: Deployment
- [ ] Review với team
- [ ] Deploy to staging
- [ ] Smoke test
- [ ] Deploy to production
- [ ] Monitor

---

## 10. Notes & Warnings

⚠️ **QUAN TRỌNG**:
- Đây là BREAKING CHANGE lớn
- Cần sync với FE team trước khi deploy
- Cần có rollback plan
- Test kỹ trước khi deploy production

📝 **GHI CHÚ**:
- Có thể có nhiều files khác chưa được list ở đây
- Cần chạy grep commands để tìm đầy đủ
- Update checklist này khi phát hiện files mới

---

**Last Updated**: 2026-12-06  
**Updated By**: Kiro (Claude AI)
