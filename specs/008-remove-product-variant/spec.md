# Feature Specification: Bỏ biến thể sản phẩm, bán từng tài khoản TikTok

**Feature Branch**: `008-remove-product-variant`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Bỏ hoàn toàn ProductVariant. Shop bán từng tài khoản TikTok cụ thể trên lưới (REQ-02). Product = Kho (tên, mô tả, ảnh chung, danh mục, thời hạn bảo hành cho mọi tài khoản trong Kho). InventoryItem = 1 tài khoản TikTok, có Kho và giá bán riêng (cộng giá vốn đã có). Xóa bảng biến thể bằng migration mới có chuyển dữ liệu. Giỏ, checkout ví, QR và Partner mua đúng tài khoản khách chọn. Lưới công khai theo tài khoản. Phạm vi: docs + spec + BE; FE ngoài phạm vi."

## Bối cảnh và quyết định đã chốt

Chủ shop chốt ngày 17/12/2026 (thay câu "giá bán và bảo hành theo phân loại" của D1 trong kế hoạch K0–K5):

- Shop **không bán theo biến thể/gói**. Biến thể (`ProductVariant`) là di sản của mô hình bán hàng số theo lô, mua theo số lượng rồi hệ thống cấp hàng cũ nhất.
- **Kho** (`Product`) là nhóm tài khoản: tên, mô tả, ảnh chung, danh mục, trạng thái và **thời hạn bảo hành** áp dụng cho mọi tài khoản trong Kho.
- **Tài khoản** (`InventoryItem`) là đơn vị khách chọn và mua. Mỗi tài khoản có **giá bán riêng** và giá vốn riêng.
- Bảng biến thể bị **xóa trong đợt này**, sau khi dữ liệu đã chuyển sang Kho và tài khoản.
- Phạm vi: tài liệu, Spec Kit và backend. Frontend làm ở đợt thiết kế UI sau.

Quy tắc liên quan: REQ-02, BIZ-07, BIZ-08, BIZ-10, BIZ-11, BIZ-12, BIZ-34, Hiến pháp II, III, IV.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Khách xem lưới tài khoản và mua đúng tài khoản đã chọn bằng ví (Priority: P1)

Khách mở lưới, mỗi ô là một tài khoản TikTok với ảnh, thông tin công khai và giá riêng. Khách thêm tài khoản B vào giỏ, thanh toán bằng ví và nhận đúng B, kể cả khi trong cùng Kho có tài khoản A nhập trước B.

**Why this priority**: Đây là lời hứa cốt lõi của REQ-02 và D1. Hiện checkout cấp tài khoản cũ nhất của biến thể, nên khách có thể nhận sai tài khoản.

**Independent Test**: Tạo Kho có A (nhập trước, giá 100.000đ) và B (nhập sau, giá 120.000đ). Khách thêm B, thanh toán ví. Kiểm tra ví trừ 120.000đ, B ở trạng thái đã bán gắn vào dòng đơn, A vẫn còn bán.

**Acceptance Scenarios**:

1. **Given** Kho đang bán có A và B cùng khả dụng, **When** khách xem lưới, **Then** A và B là hai ô riêng, mỗi ô hiện giá của chính tài khoản đó và không chứa thông tin đăng nhập hay giá vốn.
2. **Given** giỏ có B, **When** khách thanh toán ví đủ tiền, **Then** đơn có một dòng gắn đúng B, giá dòng bằng giá của B, hạn bảo hành tính theo thời hạn của Kho, B chuyển sang đã bán, A không đổi.
3. **Given** khách đã thêm B vào giỏ, **When** khách thêm B lần nữa, **Then** giỏ vẫn chỉ có một dòng B.
4. **Given** B đã được khách khác mua trước, **When** khách thanh toán giỏ có B, **Then** hệ thống báo hết hàng, không trừ tiền, không tạo đơn và không cấp A thay cho B.

---

### User Story 2 - Chủ shop quản lý Kho và tài khoản không qua biến thể (Priority: P1)

Chủ shop tạo Kho với tên, mô tả, ảnh, thời hạn bảo hành. Chủ shop thêm tài khoản vào Kho (từng tài khoản hoặc nhập tệp), mỗi tài khoản có giá bán, giá vốn, ảnh, thông tin công khai và dữ liệu bàn giao mã hóa. Không có màn hình hay API nào yêu cầu tạo biến thể.

**Why this priority**: Không có bước này thì không có tài khoản để bán. Bỏ biến thể cũng loại bỏ bước tạo "biến thể mặc định" vô nghĩa.

**Independent Test**: Tạo Kho, thêm hai tài khoản giá khác nhau, sửa giá một tài khoản, nhập tệp có cột giá. Kiểm tra danh sách admin trả đúng giá từng tài khoản và giá công khai trên lưới đổi theo.

**Acceptance Scenarios**:

1. **Given** chủ shop đã đăng nhập ADMIN, **When** tạo tài khoản với Kho, giá bán và dữ liệu bàn giao, **Then** tài khoản được lưu với đúng Kho và giá, dữ liệu bàn giao được mã hóa.
2. **Given** một tài khoản đang khả dụng, **When** chủ shop đổi giá, **Then** lưới hiện giá mới; đơn đã mua trước đó giữ nguyên giá cũ.
3. **Given** tệp nhập có cột giá bán, **When** chủ shop nhập vào một Kho, **Then** mỗi dòng hợp lệ thành một tài khoản có giá của dòng đó; dòng thiếu giá hoặc giá không hợp lệ bị báo lỗi đúng số dòng và không ghi dở lô.
4. **Given** hệ thống sau thay đổi, **When** gọi các API quản lý biến thể cũ, **Then** các API đó không còn tồn tại.
5. **Given** Kho đổi thời hạn bảo hành, **When** khách mua tài khoản sau đó, **Then** hạn bảo hành của đơn mới theo thời hạn mới; đơn cũ không đổi.

---

### User Story 3 - Thanh toán QR giữ và bán đúng tài khoản đã chọn (Priority: P2)

Khách chọn thanh toán QR cho giỏ có B. Hệ thống giữ đúng B trong thời gian chờ tiền. Khi tiền về, B được bán và giao; khi hết hạn, B được nhả về khả dụng.

**Why this priority**: QR hiện cũng cấp tài khoản cũ nhất theo biến thể. Kế hoạch K2 từng định tắt QR để tránh giao sai; giữ đúng tài khoản giải quyết tận gốc.

**Independent Test**: Tạo đơn QR cho B, kiểm tra B ở trạng thái giữ chỗ gắn đơn, A vẫn khả dụng. Giả lập tiền về: B đã bán, chỉ dòng B bị xóa khỏi giỏ. Giả lập hết hạn ở ca khác: B khả dụng lại.

**Acceptance Scenarios**:

1. **Given** giỏ có B, **When** khách tạo đơn QR, **Then** đúng B được giữ cho đơn, tổng tiền bằng giá B (sau giảm giá nếu có).
2. **Given** đơn QR đang chờ cho B, **When** tiền về hợp lệ, **Then** B được bán cho đơn, chỉ dòng giỏ của B bị xóa, ví không đổi.
3. **Given** đơn QR hết hạn, **When** worker hết hạn chạy, **Then** B về khả dụng và có thể bán cho người khác.

---

### User Story 4 - Đối tác mua theo mã tài khoản (Priority: P2)

Hệ thống đối tác duyệt danh sách tài khoản khả dụng kèm giá từng tài khoản và đặt mua bằng mã tài khoản. Không còn kiểu mua theo biến thể và số lượng.

**Why this priority**: Partner dùng chung kho và giá với website; giữ hai cách mua sẽ để lại đường cấp tài khoản ngẫu nhiên.

**Independent Test**: Gọi API đối tác đặt mua bằng mã B; kiểm tra đơn có B và giá B. Gửi yêu cầu theo kiểu cũ (biến thể + số lượng) bị từ chối với lỗi kiểm tra dữ liệu.

**Acceptance Scenarios**:

1. **Given** đối tác có quyền mua, **When** đặt mua bằng mã tài khoản khả dụng, **Then** đơn gắn đúng tài khoản đó, ví đối tác trừ đúng giá tài khoản.
2. **Given** yêu cầu thiếu mã tài khoản, **When** đối tác gửi, **Then** bị từ chối, không trừ tiền.
3. **Given** danh sách sản phẩm cho đối tác, **When** đối tác đọc, **Then** mỗi Kho có giá thấp nhất và số tài khoản khả dụng, không có danh sách biến thể.

---

### User Story 5 - Dữ liệu cũ được chuyển sang mô hình mới không mất lịch sử (Priority: P1)

Khi nâng cấp, giá của từng tài khoản lấy từ biến thể cũ của nó, thời hạn bảo hành của Kho lấy từ biến thể cũ, đơn cũ giữ nguyên tên, giá, hạn bảo hành đã chụp lúc mua và vẫn tra được về Kho.

**Why this priority**: Không được làm sai lịch sử đơn, ví hay tài khoản đã bán (Hiến pháp II, IV; BIZ-12, BIZ-23).

**Independent Test**: Trên bản sao dữ liệu có biến thể, đơn, giỏ: chạy nâng cấp, đối chiếu số tài khoản, giá, số đơn, tổng tiền đơn trước và sau; chạy hạ cấp rồi nâng cấp lại thành công.

**Acceptance Scenarios**:

1. **Given** tài khoản thuộc biến thể giá 89.000đ, **When** nâng cấp, **Then** tài khoản có giá 89.000đ và thuộc Kho của biến thể đó.
2. **Given** Kho có hai biến thể bảo hành 3 và 7 ngày, **When** nâng cấp, **Then** Kho có thời hạn 7 ngày (lấy lớn nhất).
3. **Given** đơn cũ, **When** nâng cấp, **Then** tên sản phẩm, tên biến thể, mã SKU, đơn giá, số lượng, tổng tiền và hạn bảo hành của dòng đơn giữ nguyên; dòng đơn tra được Kho.
4. **Given** giỏ cũ có dòng theo biến thể, **When** nâng cấp, **Then** các dòng giỏ đó bị xóa (không thể suy ra tài khoản cụ thể); không có dòng giỏ nào trỏ vào tài khoản sai.

---

### Edge Cases

- Tài khoản giá 0 hoặc chưa có ảnh: không xuất hiện trên lưới, không thêm được vào giỏ, không mua được.
- Kho chuyển sang ngừng bán sau khi khách đã thêm tài khoản vào giỏ: giỏ đánh dấu không mua được, checkout từ chối.
- Chủ shop đổi giá sau khi khách thêm giỏ: checkout tính theo giá hiện tại đọc lại trong giao dịch.
- Tài khoản đang được giữ cho đơn QR: không hiện trên lưới, thêm giỏ bị từ chối, checkout người khác báo hết hàng.
- Hai khách cùng thanh toán B: đúng một người thành công; người kia nhận lỗi hết hàng, không trừ tiền, không nhận A.
- Chủ shop đổi Kho của tài khoản đã bán hoặc đang giữ: bị từ chối.
- Đơn cũ có dòng số lượng lớn hơn 1: vẫn hiển thị và tra cứu được như trước.
- Kho không còn tài khoản khả dụng: vẫn xem được trang Kho, lưới rỗng, giá thấp nhất để trống.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống MUST lưu giá bán trên từng tài khoản (số tiền VND, không âm). Tài khoản chỉ được bán khi giá lớn hơn 0.
- **FR-002**: Hệ thống MUST gắn mỗi tài khoản trực tiếp vào đúng một Kho; Kho lưu thời hạn bảo hành (số ngày, có thể để trống là không bảo hành).
- **FR-003**: Hệ thống MUST bỏ hoàn toàn khái niệm biến thể khỏi dữ liệu, API quản trị, API công khai, API đối tác, giỏ và đơn mới.
- **FR-004**: Hệ thống MUST cung cấp danh sách công khai các tài khoản đang bán (khả dụng, giá lớn hơn 0, Kho đang bán, là Kho TikTok), lọc theo Kho, tìm theo từ khóa, sắp xếp theo giá hoặc thời gian, có phân trang; và xem chi tiết một tài khoản đang bán.
- **FR-005**: Danh sách và chi tiết công khai MUST chỉ trả thông tin công khai (mã tài khoản, Kho, tên Kho, giá, thời hạn bảo hành, ảnh, thông tin công khai); MUST NOT trả dữ liệu bàn giao, giá vốn, metadata nội bộ.
- **FR-006**: Danh sách và chi tiết Kho công khai MUST trả giá thấp nhất và số tài khoản đang bán tính từ tài khoản, không trả danh sách biến thể.
- **FR-007**: Giỏ MUST nhận mã tài khoản; mỗi dòng là một tài khoản; thêm trùng không tạo dòng mới hay tăng số lượng; không có thao tác đổi số lượng.
- **FR-008**: Thêm vào giỏ MUST từ chối tài khoản không đang bán; thêm giỏ không giữ chỗ tài khoản.
- **FR-009**: Checkout ví và tạo đơn QR MUST khóa và giữ đúng từng tài khoản trong giỏ, đọc lại giá và trạng thái trong cùng giao dịch; nếu một tài khoản không còn khả dụng thì hủy cả giao dịch và báo hết hàng, MUST NOT cấp tài khoản khác thay thế.
- **FR-010**: Dòng đơn mới MUST chụp tên Kho, giá tài khoản, hạn bảo hành theo Kho tại lúc mua và tham chiếu Kho; mỗi dòng đơn mới ứng với đúng một tài khoản.
- **FR-011**: Khi đơn QR được thanh toán, hệ thống MUST xóa khỏi giỏ đúng các dòng tài khoản đã mua.
- **FR-012**: Chủ shop MUST tạo, sửa, nhập tệp tài khoản với Kho và giá bán; MUST NOT đổi Kho hoặc giá của tài khoản đã bán hoặc đang giữ.
- **FR-013**: API đối tác MUST chỉ nhận mua theo mã tài khoản; yêu cầu theo biến thể hoặc số lượng bị từ chối.
- **FR-014**: Nâng cấp dữ liệu MUST chuyển giá biến thể sang từng tài khoản, thời hạn bảo hành lớn nhất của các biến thể sang Kho, tham chiếu Kho sang dòng đơn; xóa dòng giỏ cũ; sau đó xóa bảng và cột biến thể. Hạ cấp MUST tạo lại được cấu trúc cũ với một biến thể mặc định cho mỗi Kho.
- **FR-015**: Nâng cấp MUST NOT thay đổi tên, đơn giá, số lượng, tổng tiền, hạn bảo hành của dòng đơn cũ, và MUST NOT đổi trạng thái tài khoản.
- **FR-016**: Báo cáo lợi nhuận, bảo hành, đánh giá và đối soát hiện có MUST tiếp tục chạy với đơn cũ và đơn mới.

### Key Entities *(include if feature involves data)*

- **Kho (Product)**: nhóm tài khoản; tên, slug, mô tả, ảnh chung, danh mục, trạng thái, thời hạn bảo hành. Một Kho có nhiều tài khoản.
- **Tài khoản (InventoryItem)**: một tài khoản TikTok; thuộc một Kho; giá bán, giá vốn, ảnh, thông tin công khai, dữ liệu bàn giao mã hóa, trạng thái (khả dụng, giữ chỗ, đã bán, hủy).
- **Dòng giỏ (CartItem)**: một tài khoản khách định mua; không giữ chỗ.
- **Dòng đơn (OrderItem)**: ảnh chụp lúc mua (tên, giá, hạn bảo hành) và tham chiếu Kho; tài khoản đã giao trỏ về dòng đơn.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Trong 100% ca thử mua (ví, QR, đối tác), tài khoản giao cho khách trùng với tài khoản khách đã chọn.
- **SC-002**: Khi hai khách tranh mua cùng một tài khoản, đúng một người thành công trong 100% lần thử; người còn lại không bị trừ tiền.
- **SC-003**: Chủ shop đưa một tài khoản lên bán chỉ với thao tác tạo Kho và tạo tài khoản, không có bước biến thể.
- **SC-004**: Sau nâng cấp, số tài khoản, số đơn, tổng tiền đơn và tổng giá vốn khớp 100% với trước nâng cấp; mọi tài khoản có giá bằng giá biến thể cũ.
- **SC-005**: Không phản hồi công khai hay của đối tác nào chứa dữ liệu bàn giao hoặc giá vốn.
- **SC-006**: Không còn tham chiếu biến thể trong API đang phục vụ và trong tài liệu đang có hiệu lực (trừ tài liệu lịch sử).

## Assumptions

- Kho Buff (sản phẩm ẩn `buff-<slug>`) không dùng biến thể và giữ nguyên cách tính giá riêng; tài khoản và lưới chỉ áp dụng cho Kho TikTok.
- Mọi tài khoản TikTok giao tự động; loại giao hàng thủ công của biến thể không còn cần.
- Điều kiện có ảnh trước khi đăng bán (D2) và tải ảnh Cloudinary thuộc K1, không thuộc đợt này; lưới chỉ lọc theo trạng thái, giá và Kho.
- Mã giảm giá tính trên tổng tiền giỏ như hiện tại; phạm vi theo sản phẩm tiếp tục dùng mã Kho.
- Yêu thích và lượt xem vẫn theo Kho.
- Trước khi chạy nâng cấp trên DB thật phải sao lưu; đợt này chỉ chạy trên DB staging.
- Frontend sẽ đổi theo hợp đồng mới ở đợt thiết kế UI; trong thời gian đó FE cũ gọi API biến thể sẽ lỗi.
