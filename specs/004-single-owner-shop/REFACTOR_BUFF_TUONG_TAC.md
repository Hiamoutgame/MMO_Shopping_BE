# Refactor Buff Tương Tác - Chuẩn Hóa Nghiệp Vụ

**Ngày tạo**: 2026-12-06  
**Trạng thái**: Draft  
**Mục đích**: Sửa hiểu nhầm nghiệp vụ buff tương tác và chuẩn hóa lại entities, docs, APIs

---

## 1. Tóm Tắt Vấn Đề

### 1.1. Nghiệp vụ bị hiểu nhầm

**Hiểu nhầm (code hiện tại)**:
- Buff tương tác = khách gửi "mã mời game" (invite code)
- Shop dùng nhiều tài khoản để "tham gia" mã mời đó
- Campaign quản lý các mã mời từ khách
- Entity: `BuffParticipant` lưu `inviteCode` (encrypted)

**Nghiệp vụ đúng (theo yêu cầu thực tế)**:
- Buff tương tác = **dịch vụ hỗ trợ call API/tools để buff tương tác cho acc TikTok**
- Khách có acc TikTok bị flop → muốn tăng tương tác (view, like, follow, comment)
- Shop sử dụng tools của thầy (đã có sẵn) để buff tương tác
- Campaign quản lý các **gói buff** (buff view, buff like, buff follow, etc.)

### 1.2. Điểm khác biệt quan trọng

| Khía cạnh | Hiểu nhầm | Đúng nghiệp vụ |
|-----------|-----------|----------------|
| **Input từ khách** | Mã mời game (string) | Thông tin acc TikTok cần buff (username hoặc URL profile) |
| **Mục đích** | Shop giúp khách tham gia sự kiện game | Shop buff tương tác cho acc TikTok của khách |
| **Số lượng** | Số tài khoản shop dùng để tham gia | Số lượt tương tác cần buff (100 view, 50 like, 20 follow, etc.) |
| **Campaign** | Gắn với sự kiện game | Gắn với loại buff (view, like, follow, comment) |
| **Output** | Tài khoản game tham gia thành công | Số lượt tương tác thực tế đã buff |
| **Tools** | Chưa có trong code | Tools của thầy (đã có sẵn) - call API để buff |

---

## 2. Phân Tích Tác Động

### 2.1. Entities cần refactor

#### `BuffCampaign` - CẦN CẬP NHẬT SEMANTICS

**Hiện tại**:
```typescript
@Column({ name: 'target_quantity', type: 'int' })
targetQuantity!: number; // Số tài khoản hỗ trợ tối đa cho MỖI mã
```

**Cần đổi thành**:
```typescript
@Column({ name: 'max_quantity_per_order', type: 'int' })
maxQuantityPerOrder!: number; // Số lượt buff tối đa cho MỖI đơn hàng

@Column({ type: 'enum', enum: BuffType })
buffType!: BuffType; // VIEW | LIKE | FOLLOW | COMMENT | SHARE
```

#### `BuffParticipant` - CẦN REFACTOR HOÀN TOÀN

**Tên entity sai**: `Participant` gợi ý "người tham gia", không phù hợp với nghiệp vụ buff.

**Đề xuất đổi tên**: `BuffParticipant` → **`BuffRequest`** hoặc **`BuffOrder`**

**Fields cần thay đổi**:

| Hiện tại | Đúng nghiệp vụ | Lý do |
|----------|----------------|-------|
| `inviteCode: string` (encrypted) | `targetTiktokUsername: string` hoặc `targetTiktokUrl: string` | Input không phải mã mời, mà là acc TikTok cần buff |
| `codeHash: string` | `targetAccountHash: string` | Hash để check trùng acc TikTok đang được buff |
| `quantity: number` | `requestedQuantity: number` | Số lượt buff khách yêu cầu |
| ❌ Thiếu | `completedQuantity: number` | Số lượt buff thực tế hoàn thành |
| ❌ Thiếu | `failedQuantity: number` | Số lượt buff thất bại |
| ❌ Thiếu | `toolsResults: jsonb` | Kết quả từ tools (success/fail details) |

### 2.2. DTOs cần refactor

#### `JoinCampaignDto` - CẦN ĐỔI HOÀN TOÀN

**Hiện tại**:
```typescript
export class JoinCampaignDto {
  @ApiProperty({ description: 'Mã mời của khách trong game' })
  inviteCode!: string;

  @ApiProperty({ description: 'Số tài khoản hỗ trợ cho mã mời này' })
  quantity!: number;
}
```

**Đề xuất**:
```typescript
export class CreateBuffRequestDto {
  @ApiProperty({ 
    description: 'Username TikTok hoặc URL profile cần buff',
    example: '@username_tiktok hoặc https://www.tiktok.com/@username'
  })
  tiktokTarget!: string; // Có thể là username hoặc URL

  @ApiProperty({ 
    description: 'Số lượt buff cần thực hiện',
    example: 100,
    minimum: 1
  })
  quantity!: number;

  @ApiPropertyOptional({
    description: 'URL video cụ thể nếu buff cho video (optional)',
    example: 'https://www.tiktok.com/@user/video/1234567890'
  })
  videoUrl?: string; // Chỉ cần nếu buff view/like cho video cụ thể
}
```

### 2.3. Services cần refactor

#### `BuffTuongTacService.joinCampaign()` - CẦN ĐỔI LOGIC

**Hiện tại**:
```typescript
// Kiểm tra mã mời không trùng
const codeHash = this.cryptoService.hashLookup(dto.inviteCode);
await this.assertCodeNotOpen(campaignId, codeHash);
```

**Đề xuất**:
```typescript
// Kiểm tra acc TikTok không đang được buff
const targetHash = this.cryptoService.hashLookup(dto.tiktokTarget);
await this.assertTargetNotBeingProcessed(campaignId, targetHash);
```

---

## 3. Danh Sách Các Tài Liệu Cần Cập Nhật

### 3.1. Business Docs

✅ **Cần refactor hoàn toàn**:

1. `docs/business/buff-tuong-tac.md`
   - **Vấn đề**: Toàn bộ doc viết về "mã mời game", "số tài khoản shop", "tiếp sức"
   - **Cần đổi**: Viết lại về buff TikTok, tools, số lượt tương tác

2. `specs/004-single-owner-shop/contracts/business/buff-tuong-tac.md`
   - **Vấn đề**: Giống `docs/business/buff-tuong-tac.md`
   - **Cần đổi**: Chuẩn hóa lại theo nghiệp vụ đúng

### 3.2. API Docs

✅ **Cần refactor**:

1. API endpoints naming:
   - `POST /v1/campaigns/:id/join` → `POST /v1/campaigns/:id/buff-requests`
   - `GET /v1/campaigns/my-requests` → `GET /v1/buff-requests/my`
   - `DELETE /v1/campaigns/requests/:id` → `PATCH /v1/buff-requests/:id/cancel`

### 3.3. Database Migrations

✅ **Cần tạo migration mới**:

```typescript
// Đề xuất: 1787XXXXXXXXX-RefactorBuffTuongTacEntities.ts
export class RefactorBuffTuongTacEntities implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Rename table
    await queryRunner.renameTable('chung_suc_participants', 'buff_requests');
    
    // 2. Rename columns
    await queryRunner.renameColumn('buff_requests', 'code_hash', 'target_account_hash');
    await queryRunner.renameColumn('buff_requests', 'encrypted_code', 'encrypted_target');
    await queryRunner.renameColumn('buff_requests', 'quantity', 'requested_quantity');
    
    // 3. Add new columns
    await queryRunner.addColumn('buff_requests', new TableColumn({
      name: 'completed_quantity',
      type: 'int',
      default: 0
    }));
    
    await queryRunner.addColumn('buff_requests', new TableColumn({
      name: 'failed_quantity',
      type: 'int',
      default: 0
    }));
    
    await queryRunner.addColumn('buff_requests', new TableColumn({
      name: 'tools_results',
      type: 'jsonb',
      isNullable: true
    }));
    
    // 4. Update BuffCampaign
    await queryRunner.renameColumn('chung_suc_campaigns', 'target_quantity', 'max_quantity_per_order');
    
    await queryRunner.addColumn('chung_suc_campaigns', new TableColumn({
      name: 'buff_type',
      type: 'enum',
      enum: ['VIEW', 'LIKE', 'FOLLOW', 'COMMENT', 'SHARE'],
      default: "'VIEW'"
    }));
  }
}
```

---

## 4. Plan Refactor Chi Tiết

### Phase 1: Chuẩn hóa lại Business Docs (Priority: P0)

**Mục tiêu**: Làm rõ nghiệp vụ đúng, loại bỏ mọi ám chỉ về "mã mời game"

**Tasks**:
- [ ] Viết lại `docs/business/buff-tuong-tac.md`:
  - Mô tả rõ: buff tương tác = buff cho acc TikTok
  - Input: username/URL TikTok
  - Output: số lượt buff thành công
  - Tools: đã có sẵn từ thầy
- [ ] Cập nhật `specs/004-single-owner-shop/contracts/business/buff-tuong-tac.md`
- [ ] Cập nhật User Stories (US-CS-01 đến US-CS-05)
- [ ] Cập nhật Business Rules (BR-CS-01 đến BR-CS-16)

### Phase 2: Refactor Database Schema (Priority: P0)

**Tasks**:
- [ ] Tạo migration đổi tên bảng: `chung_suc_participants` → `buff_requests`
- [ ] Đổi tên columns:
  - `code_hash` → `target_account_hash`
  - `encrypted_code` → `encrypted_target`
  - `quantity` → `requested_quantity`
- [ ] Thêm columns mới:
  - `completed_quantity: int`
  - `failed_quantity: int`
  - `tools_results: jsonb`
- [ ] Cập nhật `BuffCampaign`:
  - Đổi `target_quantity` → `max_quantity_per_order`
  - Thêm `buff_type: enum(VIEW, LIKE, FOLLOW, COMMENT, SHARE)`

### Phase 3: Refactor Entities (Priority: P0)

**Tasks**:
- [ ] Đổi tên entity: `BuffParticipant` → `BuffRequest`
- [ ] Cập nhật fields theo schema mới
- [ ] Cập nhật relations
- [ ] Cập nhật indexes:
  ```typescript
  @Index('uq_buff_requests_processing_target', ['campaignId', 'targetAccountHash'], {
    unique: true,
    where: `status IN ('PENDING', 'CHECKING', 'PROCESSING')`,
  })
  ```

### Phase 4: Refactor DTOs (Priority: P1)

**Tasks**:
- [ ] Đổi tên: `JoinCampaignDto` → `CreateBuffRequestDto`
- [ ] Cập nhật fields:
  - `inviteCode` → `tiktokTarget`
  - Thêm validation cho TikTok username/URL
  - Thêm optional `videoUrl` nếu cần buff cho video cụ thể
- [ ] Cập nhật `CreateCampaignDto`:
  - Đổi `targetQuantity` → `maxQuantityPerOrder`
  - Thêm `buffType`
- [ ] Tạo Response DTOs mới với `completedQuantity`, `failedQuantity`

### Phase 5: Refactor Services (Priority: P1)

**Tasks**:
- [ ] Đổi tên method: `joinCampaign()` → `createBuffRequest()`
- [ ] Cập nhật logic validation:
  - Kiểm tra TikTok username/URL hợp lệ
  - Kiểm tra không trùng target đang được xử lý
- [ ] Thêm method mới:
  - `processBuffRequest()` - Gọi tools để buff
  - `updateBuffProgress()` - Cập nhật tiến độ từ tools
  - `completeBuffRequest()` - Hoàn thành request với kết quả

### Phase 6: Refactor Controllers & Routes (Priority: P1)

**Tasks**:
- [ ] Đổi route:
  - `POST /v1/campaigns/:id/join` → `POST /v1/campaigns/:id/buff-requests`
  - `GET /v1/campaigns/my-requests` → `GET /v1/buff-requests/my`
- [ ] Cập nhật response format
- [ ] Cập nhật Swagger docs

### Phase 7: Cập Nhật Tests (Priority: P2)

**Tasks**:
- [ ] Cập nhật `tests/buff-tuong-tac/campaign.spec.ts`
- [ ] Thêm test cases mới cho tools integration
- [ ] Test validation TikTok username/URL

### Phase 8: Cập Nhật Frontend (Priority: P2)

**Tasks**:
- [ ] Đổi UI: input "Mã mời" → "Username TikTok hoặc URL"
- [ ] Cập nhật labels: "Số tài khoản hỗ trợ" → "Số lượt buff"
- [ ] Hiển thị progress: requested vs completed vs failed
- [ ] Cập nhật `JoinChungSucPage.tsx`

---

## 5. Từ Vựng Chuẩn (Glossary)

### Thuật ngữ ĐÚNG (nên dùng):

| Tiếng Việt | Tiếng Anh | Giải thích |
|------------|-----------|------------|
| **Buff tương tác** | Interaction boosting | Dịch vụ tăng tương tác cho acc TikTok |
| **Yêu cầu buff** | Buff request | Một lần khách gửi yêu cầu buff |
| **Tài khoản TikTok** | TikTok account / Target account | Acc TikTok của khách cần buff |
| **Số lượt buff** | Buff quantity / Interaction count | Số lượt tương tác cần thực hiện (view, like, follow) |
| **Loại buff** | Buff type | VIEW, LIKE, FOLLOW, COMMENT, SHARE |
| **Tools** | Tools / External API | Tools của thầy dùng để buff |
| **Lượt hoàn thành** | Completed quantity | Số lượt buff thành công |
| **Lượt thất bại** | Failed quantity | Số lượt buff thất bại |

### Thuật ngữ SAI (không nên dùng):

| Thuật ngữ sai | Tại sao sai | Thay bằng |
|---------------|-------------|-----------|
| ❌ Mã mời game | Không phải game, không phải mã mời | ✅ Username TikTok |
| ❌ Số tài khoản hỗ trợ | Không phải số tài khoản | ✅ Số lượt buff |
| ❌ Người tham gia (Participant) | Không có "tham gia" | ✅ Yêu cầu buff (Request) |
| ❌ Tiếp sức | Không rõ nghĩa | ✅ Buff tương tác |
| ❌ Chung sức | Legacy term, không rõ nghĩa | ✅ Buff tương tác |

---

## 6. Quyết Định Cần Chốt Trước Khi Implement

### 6.1. Format của `tiktokTarget`

**Option 1**: Chỉ nhận username (không có @)
```
username_tiktok
```

**Option 2**: Nhận username với @ hoặc không
```
@username_tiktok
username_tiktok
```

**Option 3**: Nhận cả username và URL
```
@username_tiktok
https://www.tiktok.com/@username_tiktok
```

**🔴 CẦN QUYẾT ĐỊNH**: Option nào? Recommendation: **Option 3** (linh hoạt nhất)

### 6.2. Validation TikTok username/URL

- Regex cho username hợp lệ?
- Có cần verify acc TikTok tồn tại trước khi tạo request không?
- Tools của thầy sẽ handle validation hay backend cần kiểm tra trước?

**🔴 CẦN QUYẾT ĐỊNH**: Logic validation cụ thể

### 6.3. Tools Integration

- API endpoint của tools thầy là gì?
- Authentication method (API key, Bearer token, HMAC)?
- Request/Response format?
- Webhook callback để nhận kết quả?
- Timeout và retry policy?

**🔴 CẦN QUYẾT ĐỊNH**: Integration contract với tools

### 6.4. Pricing

- Giá theo loại buff (view rẻ hơn follow)?
- Giá theo số lượng (bulk discount)?
- Giá có thay đổi theo thời gian/sự kiện không?

**🔴 CẦN QUYẾT ĐỊNH**: Price matrix

---

## 7. Breaking Changes Warning

⚠️ **LƯU Ý**: Refactor này là **BREAKING CHANGE** lớn:

1. **Database schema change** → Cần migration cẩn thận
2. **API contracts change** → Frontend phải update đồng bộ
3. **Business logic change** → Semantic hoàn toàn khác

**Khuyến nghị**:
- Tạo feature branch mới: `refactor/buff-tuong-tac-semantic-fix`
- Deploy dần theo phases
- Giữ backward compatibility nếu có data cũ
- Có rollback plan

---

## 8. Next Steps

1. ✅ Review doc này với team/khách hàng
2. ⬜ Chốt các quyết định ở mục 6
3. ⬜ Tạo feature branch mới
4. ⬜ Implement Phase 1 (Business Docs)
5. ⬜ Implement Phase 2-3 (Database + Entities)
6. ⬜ Implement Phase 4-5 (DTOs + Services)
7. ⬜ Implement Phase 6-7 (Controllers + Tests)
8. ⬜ Implement Phase 8 (Frontend)
9. ⬜ Testing toàn diện
10. ⬜ Deploy

---

**Người tạo**: Kiro (Claude AI)  
**Người review**: _[Chờ review]_  
**Người approve**: _[Chờ approve]_
