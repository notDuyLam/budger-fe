# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

### Q9. Quyền truy cập Supabase production để dump schema (cần cho Q7)
- Anh đã đăng nhập Supabase CLI (2026-11-15). Project ref là `xdglfuitwhxmqkftzcwb` (mình lấy từ URL trong `.env.local`).
- **Còn thiếu:** liên kết project. Bước này cần mật khẩu database, và anh tự gõ để mật khẩu không đi qua chat
  (hướng dẫn ở báo cáo ngày 2026-11-15, xem `history/changelog.md`).
- Mình chỉ chạy lệnh **đọc** schema (`db dump`, `db diff`), không ghi gì lên production trước bước Triển khai.
- **Mặc định tạm dùng:** dựng baseline từ các file SQL trong repo, cộng thêm cột `is_balance_masked`. Khi có dump thật thì so lại với baseline này.
- **Ảnh hưởng:** M1 (baseline). Phần test và các mốc khác vẫn làm tiếp được.
- **Trạng thái:** chờ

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
| Q7 | Hợp nhất migration | A: dump baseline, mọi thay đổi qua `supabase/migrations/` | 2026-11-14 | Cần quyền truy cập, xem Q9 |
| Q8 | Ngôn ngữ giao diện | A: giữ tiếng Anh | 2026-11-14 | |
| Q10 | Duyệt ARCHITECTURE 2.2/3.2, spec, roadmap, mục 4 | Ok, trừ ràng buộc "không được trả vượt số còn nợ": **được trả dư** | 2026-11-15 | ARCHITECTURE 2-5 chuyển sang ĐÃ CHỐT |
| Q11 | Trả lớn hơn số còn nợ | A: chia lần lượt vào các khoản cũ nhất trong một lần Lưu | 2026-11-15 | Kết hợp với "được trả dư": phần dư gắn vào khoản cuối |
