# Task triển khai API bán lại cho USER

Mỗi task dưới đây đang chờ triển khai. Xem [spec](spec.md), [plan](plan.md), [schema](data-model.md) và [hợp đồng API](contracts/README.md).

## Phase 1 · Nền tảng dùng chung

- [ ] T001 [US1, US2, US3, US4] Thêm và review migration cho `api_keys`, attribution order và `partner_retail_sales`. Chạy up/down/up trên DB test và đối chiếu dữ liệu đơn cũ. `src/database/migrations/`
- [ ] T002 [US1, US2] Tạo DTO và redaction cho header, secret response và delivery payload. Rà logger, error tracking, reverse proxy và Swagger. `src/common/`
- [ ] T003 [US1, US2] Cấu hình mở API theo môi trường, danh sách variant TikTok AUTO, quota và rate limit. Chuẩn bị account, ví và kho staging.

## Phase 2 · USER cấp key và xác thực API (US1)

- [ ] T004 [US1] Cấp, list, revoke theo JWT USER. Lưu prefix/hash, kiểm quota trong transaction và ghi sự kiện audit. `src/modules/identity/`
- [ ] T005 [US1] Thêm scope guard, trạng thái account, rate limit và cập nhật thời gian sử dụng theo nhịp. `src/modules/identity/`
- [ ] T006 [US1] Dựng trang API keys, modal sao chép một lần, thu hồi và hướng dẫn thay key trong frontend.
- [ ] T007 [US1] Test cấp/tra/thu hồi không lộ secret, quota đồng thời, scope và user khác, account bị khóa và request sau revoke. Đạt SC-001.

## Phase 3 · Mua, giao và đối soát đơn (US2)

- [ ] T008 [US2] Thêm danh sách inventory công khai cho người có key, DTO chỉ gồm metadata được phép. Giá lấy từ Catalog. `src/modules/inventory/`, `src/modules/catalog/`
- [ ] T009 [US2] Thêm checkout theo inventory ID và claim idempotency chống trùng xuyên khóa. Dùng Finance debit, snapshot chuẩn Commerce và ghi attribution. Rà khóa theo account, key, giá, inventory và ví. `src/modules/commerce/`, `src/modules/system/`
- [ ] T010 [US2] API tra đơn và endpoint bàn giao theo owner/scope. Rà ảnh hưởng của hoàn toàn phần và một phần tới giao payload. `src/modules/commerce/`
- [ ] T011 [US2] Test retry sau commit, payload đổi, reference trùng, key thay, hết hàng, giá đổi, thiếu ví và tranh mua cùng một món qua web/API. Đạt SC-002.

## Phase 4 · Hai dashboard và doanh số (US3, US4)

- [ ] T012 [US3] API đồng bộ snapshot bán lẻ có revision và guard owner. Kiểm tra các trạng thái, replay và stale write. `src/modules/commerce/`
- [ ] T013 [US3, US4] Query báo cáo, phân trang và filter. Tổng hợp ledger trước khi join, đưa phí nhập và số bán lẻ lên user report, đưa ledger/thanh toán đã đối soát lên admin report. `src/modules/system/`
- [ ] T014 [US3] Trang **Tích hợp API** hiển thị đơn, chỉ số theo key, độ phủ bán lẻ, ví và đường dẫn hướng dẫn.
- [ ] T015 [US4] Trang **Đối tác API** hiển thị key theo user, drill-down order, nạp SePay đã đối soát và dashboard chỉ đọc.
- [ ] T016 [US3, US4] Test fixture 200.000/80.000/100.000, hoàn hai phía, không có dữ liệu bán lẻ và nạp chưa xác nhận. Test báo cáo key thu hồi và không có đơn. Đạt SC-003/004.

## Phase 5 · Nghiệm thu và xuất bản

- [ ] T017 [US1, US2, US3, US4] Chạy build/lint BE và FE, bộ test nghiệp vụ và smoke test tài liệu. Đối chiếu đủ 10 mục hợp đồng với Swagger/DTO.
- [ ] T018 [US1, US2, US3, US4] Chạy [quickstart](quickstart.md) trên staging với key và kho mẫu. Xác nhận guard, quota, audit, reconciliations và tính đúng dashboard. Đạt SC-005.
- [ ] T019 [US1, US2, US3, US4] Xuất bản tài liệu tích hợp, sau đó bật cấu hình production khi các tiêu chí nghiệm thu đã đạt.

## Phụ thuộc

Phase 1 → Phase 2 → Phase 3. Đồng bộ và báo cáo ở Phase 4 cần các order đã có attribution. Có thể dựng giao diện theo hợp đồng song song với API. Phase 5 nghiệm thu cả hai phần.
