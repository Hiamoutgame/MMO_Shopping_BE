# Quy trình Spec Kit với Opus, Haiku và Sonnet

Scope: Internal

Tài liệu này mô tả cách làm một feature bằng Spec Kit trong Claude Code, chia việc cho ba model. Quy tắc dự án vẫn theo [hiến pháp](../../.specify/memory/constitution.md); khi hai bên lệch nhau, hiến pháp thắng.

## 1. Phân vai

| Vai | Model | Chạy ở đâu | Được làm | Không được làm |
| --- | --- | --- | --- | --- |
| Điều phối | Opus | Phiên chính (`/model opus`) | Chạy lệnh `/speckit-*`, viết spec/plan/tasks, viết prompt giao việc, review diff | Tự viết code khi đã có `coder` |
| Tìm kiếm | Haiku | Agent `finder` | Glob, Grep, Read; báo `path:line`, task chưa làm, chỗ code lệch spec | Sửa file, đề xuất thiết kế |
| Viết code | Sonnet | Agent `coder` | Làm đúng task ID được giao, chạy build/test/lint, đánh `[X]` trong `tasks.md` | Đổi thiết kế, sửa `spec.md`/`plan.md`/`checklists/`, sửa migration cũ |

Hai agent `finder` và `coder` nằm ở cấp user (`~/.claude/agents/`), nên không có trong repo. Lệnh Spec Kit cho Claude nằm trong `.claude/skills/speckit-*`; Cursor vẫn dùng `.cursor/skills/speckit-*`.

## 2. Luồng làm một feature

```mermaid
flowchart TD
    A[Ý tưởng feature] --> B["/speckit-specify (Opus)"]
    B --> C["/speckit-clarify (Opus)"]
    C --> D{Spec ổn?}
    D -- Chưa --> C
    D -- Ổn --> E["finder: tìm module, entity, API liên quan"]
    E --> F["/speckit-plan (Opus)"]
    F --> G["/speckit-tasks (Opus)"]
    G --> H["/speckit-analyze (Opus)"]
    H --> I["coder: làm một nhóm task"]
    I --> J["Opus review diff"]
    J -- Cần sửa --> I
    J -- Ổn --> K{Còn task?}
    K -- Còn --> I
    K -- Hết --> L["/speckit-converge (Opus)"]
    L -- Có task mới --> I
    L -- Đủ --> M[Commit]
```

| Bước | Ai làm | Lệnh hoặc prompt | Kết quả |
| --- | --- | --- | --- |
| 1. Đặc tả | Opus | `/speckit-specify <mô tả feature>` | `specs/NNN-<feature>/spec.md` |
| 2. Làm rõ | Opus | `/speckit-clarify` | Câu trả lời ghi ngược vào `spec.md` |
| 3. Khảo sát code | Haiku | "Dùng finder tìm module, entity, route liên quan tới …" | Danh sách `path:line` để Opus đưa vào plan |
| 4. Kế hoạch | Opus | `/speckit-plan` | `plan.md`, `data-model.md`, `contracts/`, `quickstart.md` |
| 5. Chia task | Opus | `/speckit-tasks` | `tasks.md` có ID, `[P]`, user story |
| 6. Soát chéo | Opus | `/speckit-analyze` | Báo cáo lệch giữa spec, plan, tasks (không sửa file) |
| 7. Viết code | Sonnet | "Giao coder làm T010–T015 trong specs/NNN-…" | Code, test, task đánh `[X]` |
| 8. Review | Opus | Đọc diff và báo cáo của `coder` | Duyệt, hoặc giao `coder` sửa |
| 9. Rà phần còn thiếu | Opus | `/speckit-converge` | Task mới cho phần chưa làm, nếu có |

**Không dùng `/speckit-implement`** trong luồng này: lệnh đó để phiên chính (Opus) tự viết toàn bộ code. Bước 7 thay thế nó.

## 3. Giao việc cho `coder`

Mỗi lần giao một nhóm task nhỏ, cùng một user story, để Opus review được trong một lượt. Prompt nên có:

- Thư mục feature: `specs/NNN-<feature>/`.
- Task ID cần làm, ví dụ `T010–T015`.
- Quyết định Opus đã chốt mà `tasks.md` chưa ghi (tên hàm, chỗ đặt file, cách xử lý lỗi).
- Điều cần tránh, ví dụ "không đổi response của `GET /api/v1/orders`".

Mẫu:

```text
Dùng coder làm T010–T015 trong specs/007-user-partner-api/.
Đặt service mới ở src/modules/partner/services/partner-order.service.ts.
Trừ ví qua FinanceService.debit, không ghi thẳng WalletTransaction.
Không đổi contract của các endpoint đã có.
```

`coder` báo lại: file đã sửa, task đã tick, kết quả build/test/lint, phần làm khác plan và lý do.

## 4. Review của Opus

Trước khi giao nhóm task tiếp theo, Opus kiểm tra:

1. Diff chỉ chạm các file task yêu cầu.
2. Không vi phạm hiến pháp: tiền và hàng trong một transaction, không lộ dữ liệu nhạy cảm, schema đổi bằng migration mới.
3. Contract trong `contracts/` khớp với code.
4. Task được tick `[X]` thật sự đã có code và test.
5. Build, test, lint pass; lỗi có từ trước được ghi rõ là có từ trước.

## 5. Dùng `finder` lúc nào

- Trước `/speckit-plan`: tìm module, entity, route, migration liên quan.
- Trước khi giao `coder`: "liệt kê task chưa làm trong specs/NNN-…".
- Sau khi `coder` xong: "kiểm tra task đã tick [X] trong specs/NNN-… có file tương ứng chưa".

## 6. Lưu ý

- Lệnh Spec Kit trong Claude Code dùng dấu gạch ngang: `/speckit-plan`, không phải `/speckit.plan`.
- Script của Spec Kit là bash (`.specify/scripts/bash/`), chạy qua Git Bash trên Windows.
- Tài liệu lịch sử (`specs/*/history/`, `docs/note/`, `docs/changes/`) chỉ để đối chiếu, không sửa ngược.
- Khi chỉnh tài liệu trong `specs/000-foundation/contracts/`, cập nhật cả bản gốc trong `docs/` theo [quy ước của specs](../../specs/README.md).
