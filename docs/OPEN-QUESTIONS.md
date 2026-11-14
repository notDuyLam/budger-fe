# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

### Q9. Quyền truy cập Supabase production để dump schema (cần cho Q7)
- **Cần từ anh**, chọn một trong hai:
  - (a) Chạy `npx supabase login` trên máy này, rồi cho mình biết project ref (chuỗi trong URL Supabase, dạng `abcd1234…`) và mật khẩu database.
  - (b) Tự chạy `npx supabase db dump --linked -f schema_prod.sql` rồi gửi file cho mình.
- **Đề xuất:** (a). Mình sẽ chỉ chạy lệnh **đọc** schema (`db dump`, `db diff`), không ghi gì lên production cho tới khi anh duyệt ở mốc M5.
- **Mặc định tạm dùng:** dựng baseline từ các file SQL trong repo, cộng thêm cột `is_balance_masked`. Khi có dump thật thì so lại với baseline này.
- **Ảnh hưởng:** M1 (baseline). Phần test và các mốc khác vẫn làm tiếp được.
- **Trạng thái:** chờ

### Q10. Duyệt thiết kế chi tiết và kế hoạch đại tu (cổng duyệt trước khi code)
Cần anh duyệt 4 thứ:
1. `ARCHITECTURE.md` mục 2.2 (data model đích) và 3.2 (đăng nhập đích).
2. Spec trong các file tính năng: `transactions.md`, `dashboard-wallets.md`, `debts.md`, `auth-account.md`.
3. Các mốc trong `history/roadmap.md`.
4. Đề xuất cho mục 4 của ARCHITECTURE: chốt luồng 1 và 2, để luồng 3 (đồng bộ ngân hàng) chưa chốt.
- **Đề xuất:** "ok" cả 4.
- **Mặc định tạm dùng:** chưa code gì. Trong lúc chờ, chỉ chuẩn bị những việc không phụ thuộc vào đáp án (cài công cụ test).
- **Ảnh hưởng:** toàn bộ đợt đại tu.
- **Trạng thái:** chờ

### Q11. Cách nhập một lần trả lớn hơn số nợ còn lại
Ví dụ: A còn nợ anh 2 khoản, 100k và 50k. A trả anh 150k.
- **Lựa chọn:**
  - **A (đề xuất):** trả lần lượt từ khoản cũ nhất. App tự tách thành 2 dòng trả (100k + 50k) trong cùng một lần lưu, và thẻ xác nhận hiện rõ "trả khoản 100k (hết) + khoản 50k (hết)". Anh vẫn chỉ bấm Lưu một lần.
  - **B:** báo lỗi "khoản này chỉ còn 100k", anh tự nhập 2 lần. Đơn giản hơn nhưng tốn thêm thao tác.
  - **C:** cho phép trả dư, phần dư thành một khoản nợ mới theo chiều ngược lại. Linh hoạt nhất nhưng dễ gây khó hiểu.
- **Mặc định tạm dùng:** B (an toàn nhất) cho tới khi anh trả lời.
- **Ảnh hưởng:** spec `debts.md`, hàm `save_transaction`, AI chat.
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
