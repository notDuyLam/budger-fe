# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

Phát sinh sau khi kiểm dữ liệu production (Q15) và đọc câu mẫu của người dùng (Q17), 2026-11-15.
Số liệu: `reference/production-data-check.md`. Câu mẫu: `reference/ai-samples.md`.

| # | Câu hỏi | Đề xuất | Mặc định tạm dùng | Ảnh hưởng | Trạng thái |
|---|---|---|---|---|---|
| Q18 | 16/23 khoản trả nợ cũ không gắn với nợ nào, 13 khoản nợ "Paid" không trỏ tới lần trả nào. 12 cặp khớp tuyệt đối (cùng đối tác, cùng số tiền, trả sau nợ, mỗi cặp đúng 1 ứng viên) | A: migration tự ghép 12 cặp này (liệt kê cho anh xem trước khi chạy). 1 khoản nợ + 4 khoản trả còn lại để anh quyết lúc triển khai | Viết migration theo A, chưa chạy lên production | Migration M2, Triển khai | chờ |
| Q19 | Production có 5 tài khoản. Tài khoản nào là của anh, các tài khoản còn lại là test? Một tài khoản có ví "Credit Card" chưa bật cờ thẻ tín dụng (đang âm) và ví "MoMo Wallet" đang âm | A: chỉ cho anh biết; migration giữ nguyên dữ liệu của mọi tài khoản, không tự bật cờ thẻ tín dụng. Ví âm vẫn nhận được tiền vào (Q14) | A | Triển khai | chờ |
| Q20 | 15/22 ví có số dư khác tổng giao dịch (số dư ban đầu nhập tay, sửa trực tiếp) | A: migration tạo 1 dòng ADJUSTMENT "Opening balance" cho phần chênh lệch, đặt ở thời điểm tạo ví. Số dư không đổi | A (chỉ trong code migration) | Migration M2 | chờ |
| Q21 | "nợ Bảo 30k tiền bánh mì": Bảo trả hộ, không có tiền vào ví. Hiện ghi là đi vay → ví +30k (lệch) | A: AI tạo 2 dòng trên một thẻ xác nhận, lưu cùng lúc: chi 30k (Ăn uống) + đi vay Bảo 30k. Ví không đổi, nợ +30k, chi tiêu +30k | Giữ cách cũ | M3 (AI, hàm lưu nhiều dòng) | chờ |
| Q22 | "ăn tối 200k, được bao 100k bởi Thư": ghi bao nhiêu? | A: 1 dòng chi 100k (tiền thật ra khỏi ví), ghi chú "Thư bao 100k" | Chưa chấm câu này trong bộ test AI | M3, bộ câu mẫu AI | chờ |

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
