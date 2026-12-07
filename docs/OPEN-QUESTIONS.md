# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

| # | Câu hỏi | Đề xuất | Mặc định tạm | Ảnh hưởng |
|---|---|---|---|---|
| Q23 | Chạy migration ví sinh lời (`20261207120000`) lên production lúc nào? | **A (đề xuất):** chạy cùng đợt triển khai đại tu (sau nghiệm thu, sau khi sao lưu). Production đang chạy code `main`, chưa có giao diện của tính năng này, chạy sớm không được gì. `db push` lúc này sẽ đẩy luôn cả logic tiền M2 lên production đang chạy code cũ, làm app thật lỗi. **B:** chạy riêng 3 dòng SQL ngay trong SQL Editor của Supabase production (vô hại, nhưng lệch lịch sử migration, lúc triển khai phải `migration repair`) | Đã chạy trên staging; production chưa | Chỉ thời điểm có cột trên production |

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
| Q12 | Code đồng bộ ngân hàng chưa commit | A: cất sang nhánh `bank-sync-wip`, phải ghi tài liệu đầy đủ | 2026-11-15 | Commit `89f251d`. Hướng dẫn: `reference/bank-sync-wip.md` |
| Q13 | Nợ cũ "Paid" nhưng trả chưa đủ hoặc không có lần trả | A: mở lại theo luật mới, liệt kê trước khi chạy | 2026-11-15 | Dữ liệu thật cho thấy phần lớn là khoản trả chưa được liên kết → Q18 |
| Q14 | Chặn số dư âm khi sửa giao dịch cũ | A: chỉ kiểm số dư cuối; giao dịch làm ví tăng tiền luôn được phép | 2026-11-15 | |
| Q15 | Truy vấn dữ liệu production | A, **CHỈ ĐỌC** | 2026-11-15 | Đã chạy 2 truy vấn SELECT, kết quả ở `reference/production-data-check.md` |
| Q16 | Bộ câu mẫu AI chạy bằng key thật | A, nhưng phải tối ưu (tiết kiệm quota) | 2026-11-15 | Cách chạy tiết kiệm: `reference/ai-samples.md` |
| Q17 | Câu chat thật của người dùng | 6 câu | 2026-11-15 | `reference/ai-samples.md`. Phát sinh Q21, Q22 |
| Q18 | Ghép khoản trả nợ cũ với nợ gốc | Không cần: dữ liệu production hiện tại là dữ liệu test, nhiều dòng lỗi. Người dùng sẽ tạo tài khoản mới | 2026-11-15 | Migration chỉ cần **chạy được** trên dữ liệu cũ, không cần đúng nghĩa. Xem ARCHITECTURE 2.2 (cập nhật Q18-Q20) |
| Q19 | 5 tài khoản trên production | Đều là tài khoản test, bỏ qua | 2026-11-15 | Người dùng sẽ reset dữ liệu production sau, **trước mắt để nguyên** |
| Q20 | Dòng Opening balance cho ví cũ | Bỏ qua (tài khoản test) | 2026-11-15 | Không tạo |
| Q21 | "nợ Bảo 30k tiền bánh mì" (người khác trả hộ) | A: AI tạo 2 dòng trên một thẻ, lưu cùng lúc: chi 30k + đi vay 30k | 2026-11-15 | Làm ở M3. Spec: `product/features/ai-assistant.md` |
| Q22 | "ăn tối 200k, được bao 100k bởi Thư" | A: 1 dòng chi 100k, ghi chú "Thư bao 100k" | 2026-11-15 | Spec: `product/features/ai-assistant.md` |
