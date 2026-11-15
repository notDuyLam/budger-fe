# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

Intake cho M2 → B2 (2026-11-15). Chi tiết lựa chọn và ví dụ: báo cáo Intake trong phiên ngày 2026-11-15.

| # | Câu hỏi | Đề xuất | Mặc định tạm dùng | Ảnh hưởng | Trạng thái |
|---|---|---|---|---|---|
| Q12 | Code đồng bộ ngân hàng chưa commit (gồm 3 migration nằm trong `supabase/migrations/`) | A: cất sang nhánh `bank-sync-wip`, dọn working tree | Giữ nguyên, không đụng | M2 (DB local tự chạy 3 migration này), M3 (`transactions/page.tsx`, `Sidebar.tsx`), Triển khai (nguy cơ push nhầm) | chờ |
| Q13 | Khoản nợ cũ đã `COMPLETED` nhưng tổng trả < gốc (do lỗi cũ) hoặc không có lần trả nào | A: mở lại theo luật mới, liệt kê cho anh xem trước khi chạy | A | Migration M2, Triển khai | chờ |
| Q14 | Chặn số dư âm khi sửa giao dịch cũ: kiểm số dư cuối hay mọi điểm trong lịch sử | A: chỉ kiểm số dư cuối; giao dịch làm ví tăng tiền luôn được phép | A | Trigger M2 | chờ |
| Q15 | Chạy truy vấn **chỉ đọc** trên dữ liệu production để đếm các ca đặc biệt | A: cho phép ngay | Không đọc dữ liệu, chỉ đọc schema | Thiết kế migration M2 | chờ |
| Q16 | Bộ câu mẫu kiểm độ chính xác AI chạy bằng key Gemini thật | A: cho phép, chỉ gửi câu mẫu tự viết + tên ví/danh mục của seed | Chỉ dùng Gemini mock | B1, B2 | chờ |
| Q17 | Câu chat thật anh hay gõ, để làm bộ câu mẫu AI | Anh gửi 10-20 câu (không bắt buộc) | Agent tự viết | B1, B2 | chờ |

---

## Đã trả lời

| # | Câu hỏi (rút gọn) | Đáp án | Ngày | Ghi chú |
|---|---|---|---|---|
| Q1 | Duyệt ARCHITECTURE hiện trạng | Mục 1: ok. Mục 4: cần thêm thông tin về đồng bộ ngân hàng | 2026-11-14 | Thông tin bổ sung ở `product/features/bank-notification-sync.md`. Mục 4 chuyển sang Q10 |
| Q2 | Vá chỗ hở đăng nhập/phân quyền | A: kiểm tra đăng nhập ở mọi API và server action, `user_id` + RLS cho bảng thông báo | 2026-11-14 | Phần riêng của đồng bộ ngân hàng làm cùng tính năng đó (không nằm trong đại tu) |
| Q3 | Sửa số dư ví trực tiếp | A: tạo giao dịch `ADJUSTMENT` | 2026-11-14 | ARCHITECTURE 2.2 |
| Q4 | Logic trả nợ | A: lưu hướng tiền, trỏ thẳng nợ gốc, trả từng phần, atomic | 2026-11-14 | ARCHITECTURE 2.2. Phát sinh Q11 |
| Q5 | Chặn số dư âm | A: DB chặn, riêng đồng bộ ngân hàng vẫn ghi kèm cảnh báo | 2026-11-14 | Phần cảnh báo cho đồng bộ ngân hàng hoãn theo tính năng đó |
| Q6 | Đồng bộ ngân hàng: chọn ví, chống trùng | A: mẫu chỉ định ví, không đoán; chống trùng bằng mã giao dịch hoặc số dư | 2026-11-14 | **Hoãn**: đồng bộ ngân hàng ngoài phạm vi đại tu. Ghi ở `BACKLOG.md` |
| Q7 | Hợp nhất migration | A: dump baseline, mọi thay đổi qua `supabase/migrations/` | 2026-11-14 | Đã so với production, xem Q9 |
| Q8 | Ngôn ngữ giao diện | A: giữ tiếng Anh | 2026-11-14 | |
| Q9 | Quyền truy cập production để dump schema | Người dùng tự `supabase link` | 2026-11-15 | Dump chỉ đọc: schema production khớp baseline (chi tiết ở changelog M1) |
| Q10 | Duyệt ARCHITECTURE 2.2/3.2, spec, roadmap, mục 4 | Ok, trừ ràng buộc "không được trả vượt số còn nợ": **được trả dư** | 2026-11-15 | ARCHITECTURE 2-5 chuyển sang ĐÃ CHỐT |
| Q11 | Trả lớn hơn số còn nợ | A: chia lần lượt vào các khoản cũ nhất trong một lần Lưu | 2026-11-15 | Kết hợp với "được trả dư": phần dư gắn vào khoản cuối |
