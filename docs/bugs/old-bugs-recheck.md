# Kiểm lại bug và yêu cầu cũ

> Làm **sau khi đại tu xong** và **trước khi tìm bug mới** (`.claude/rules/bug-hunt.md`, bước 1).
> Nguồn: 4 vòng test trong `docs/archive/` (V1 = `bug_list_and_changes.md`, V2 = `_2`, V3 = `_3`, V4 = `_4`)
> và kế hoạch cũ (`development_plan.md`, viết tắt DP).
>
> Cột **Kết quả**: `Chưa kiểm` / `Đạt` / `Còn lỗi → BUG-XXX` / `Không còn áp dụng` (ghi lý do).
> Cột **Cách kiểm**: `Tự động` (tên test) hoặc `Thủ công` (mô tả ngắn).

## A. Bug đã báo
| # | Nguồn | Nội dung cần kiểm | Cách kiểm | Kết quả |
|---|---|---|---|---|
| A1 | V1 BUG-01, V2 Bug 3.1 | Bộ lọc thời gian ở Analytics: chữ đọc được ở cả Light và Dark mode | | Chưa kiểm |
| A2 | V1 BUG-02, V2 Bug 2.1, V3 CRITICAL-01 | Đang ở màn khác Dashboard (gõ dở chat, mở modal), đổi tab trình duyệt hoặc thu nhỏ cửa sổ rồi quay lại: **không** bị đưa về Dashboard, không mất dữ liệu đang nhập | | Chưa kiểm |
| A3 | V2 Bug 1.1 | Không còn lỗi `PGRST201`. Recent Transactions và Debt Ledger tải được dữ liệu | | Chưa kiểm |
| A4 | V2 Bug 3.2 | Lỗi số dư âm khi lưu từ AI, và lỗi trùng đối tác ở Debt Ledger, hiện bằng toast (không chỉ log ra console) | | Chưa kiểm |
| A5 | V4 | Dashboard và Analytics cập nhật trễ sau khi tạo giao dịch (BUG-003) | | Chưa kiểm |

## B. Yêu cầu cũ: kiểm xem còn chạy đúng không
| # | Nguồn | Nội dung cần kiểm | Cách kiểm | Kết quả |
|---|---|---|---|---|
| B1 | V1 2.1, V2 Logic 1.1 | Ví thường không xuống âm được, bằng **mọi** đường: form tay, AI, sửa giao dịch cũ, chuyển ví | | Chưa kiểm |
| B2 | V1 2.1, V2 Logic 1.1 | Thẻ tín dụng: bắt đầu từ 0, âm dần khi chi; trả thẻ bằng TRANSFER; trả dư thì dương và được cộng vào Net Worth | | Chưa kiểm |
| B3 | V1 2.1, V2 Logic 1.2 | Ví ẩn: không tính vào Net Worth, không hiện số dư ở Dashboard, không có trong danh sách chọn ví khi tạo giao dịch | | Chưa kiểm |
| B4 | V2 Logic 1.2 | Nút con mắt che hoặc hiện số dư (`is_balance_masked`) | | Chưa kiểm |
| B5 | V1 2.1, V1 2.3 | Chọn màu ví; icon ví giới hạn trong 4 loại (ví, thẻ, điện thoại, sổ tiết kiệm) | | Chưa kiểm |
| B6 | V1 2.2, V2 2.1 | Transactions: phân trang; lọc theo khoảng ngày, loại, ví, danh mục, đối tác | | Chưa kiểm |
| B7 | V1 2.2, V2 2.1 | Debt Ledger: phân trang và bộ lọc | | Chưa kiểm |
| B8 | V3 II.2 | Bộ lọc đối tác nợ chỉ hiện khi loại giao dịch là DEBT_LENT, DEBT_BORROWED hoặc DEBT_REPAYMENT | | Chưa kiểm |
| B9 | V3 II.1, V4 | Bấm thẻ ví ở Dashboard thì mở form sửa ví (bottom sheet trên mobile, modal trên PC); không còn nút Manage | | Chưa kiểm |
| B10 | V4, Q3 | Sửa số dư ví: sau đại tu phải tạo giao dịch ADJUSTMENT, và lịch sử số dư không bị lệch | | Chưa kiểm |
| B11 | V1 2.2, V2 4.1 | Biểu đồ donut chuyển được giữa Chi và Thu; bấm vào một phần thì lọc chi tiết | | Chưa kiểm |
| B12 | V1 2.3, V2 3.4, V3 IV.1 | Màn Danh mục: thêm, sửa, xóa (xác nhận bằng toast); AI gợi ý icon | | Chưa kiểm |
| B13 | V1 2.4, V2 AI 3.3 | Ô ngày hẹn trả trong form tay (chỉ với cho vay/đi vay); AI quy đổi được "cuối tuần sau" ra ngày | | Chưa kiểm |
| B14 | V2 AI 3.1 | AI nhận ra TRANSFER ("chuyển 500k từ momo qua hsbc"): ví nguồn giảm, ví đích tăng đúng số tiền | | Chưa kiểm |
| B15 | V1 2.5, V3 IV.2 | Lịch sử chat được lưu, không tự tải khi mở tab; lọc được theo ngày, tuần, tháng, năm bằng lịch | | Chưa kiểm |
| B16 | V1 2.6, V2 4.3 | Không còn màn Account riêng; thông tin tài khoản nằm trong dropdown trên Header | | Chưa kiểm |
| B17 | V1 2.6, V3 III.1 | Mọi form validate bằng Zod và báo lỗi dạng chữ trên giao diện, không còn bong bóng validate mặc định của trình duyệt (form giao dịch, nợ, thêm đối tác, ví, danh mục) | | Chưa kiểm |
| B18 | V1 2.6 | Không còn input chọn mặc định của HTML; dùng Select tùy biến | | Chưa kiểm |
| B19 | V2 4.2 | Ô nhập tiền tự thêm dấu chấm khi gõ (`10000` thành `10.000`) ở mọi chỗ nhập tiền | | Chưa kiểm |
| B20 | PRD 5.1.1 | AI để trống ghi chú khi câu chat không có thêm ngữ cảnh; không tự bịa ghi chú | | Chưa kiểm |
| B21 | DP Giai đoạn 5 | AI gặp tên đối tác mới thì hỏi xác nhận trước khi tạo | | Chưa kiểm |
| B22 | PRD 5.2 | Xóa giao dịch trả nợ thì khoản nợ gốc quay về Chưa trả, và số dư được hoàn đúng | | Chưa kiểm |
| B23 | v1.0.1 | Cột "số dư sau giao dịch" đúng với số dư thật sau mỗi giao dịch, kể cả sau khi sửa hoặc xóa giao dịch cũ | | Chưa kiểm |
| B24 | DP Giai đoạn 2 | Light/Dark mode được ghi nhớ; bottom nav trên mobile, sidebar trên PC; bố cục không vỡ ở màn hình 360px | | Chưa kiểm |
| B25 | DP Giai đoạn 6 | **RLS**: user A không đọc và không sửa được dữ liệu của user B (chưa từng được kiểm) | | Chưa kiểm |
