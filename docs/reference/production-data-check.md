# Kiểm tra dữ liệu production (chỉ đọc)

> Được phép theo Q15 = A ("CHỈ ĐỌC"), 2026-11-15. Mục đích: biết các ca đặc biệt **trước** khi viết migration M2.
> File này **không** ghi tên đối tác, mô tả hay số tiền cụ thể (repo có thể công khai). Chi tiết chỉ xem lại bằng cách chạy lại truy vấn.

## Cách chạy (an toàn)
- Truy vấn: `supabase/checks/prod_readonly_1_overview.sql`, `supabase/checks/prod_readonly_2_orphans.sql`.
  Mỗi file là **một câu SELECT duy nhất**: không INSERT/UPDATE/DELETE, không gọi hàm có ghi.
- Luôn chạy trên local trước để kiểm cú pháp: `npx supabase db query --local -f <file> -o json`
- Rồi mới chạy production: `npx supabase db query --linked -f <file> -o json`
- Chạy lại ngay trước khi triển khai, vì dữ liệu có thể đã đổi.

> **Kết luận của người dùng (Q18-Q20):** cả 5 tài khoản là tài khoản test, bỏ qua các ca dưới đây. Production sẽ được reset sau.
> Migration chỉ cần chạy được không lỗi trên dữ liệu này (ví dụ dòng 0đ ở mục 8, khoản trả mồ côi ở mục 2).

## Kết quả ngày 2026-11-15
| # | Kiểm tra | Kết quả | Ảnh hưởng tới đại tu |
|---|---|---|---|
| 1 | Quy mô | 5 tài khoản, 22 ví, 15 đối tác nợ, 103 giao dịch. Toàn bộ dữ liệu tạo trong tháng 7/2026. Tài khoản lớn nhất có 81 giao dịch, trong đó có giao dịch tên "Test …" | Migration chạy cho **cả 5 tài khoản** → Q19 |
| 2 | Khoản trả nợ "mồ côi" (không khoản nợ nào trỏ tới) | **16 / 23** khoản trả | Lấy `direction` từ nợ gốc không làm được với 16 khoản này → Q18 |
| 3 | Khoản nợ `COMPLETED` nhưng không trỏ tới lần trả nào | 13 khoản | Theo Q13 = A sẽ bị mở lại → Q18 |
| 4 | Ghép (2) với (3): cùng tài khoản, cùng đối tác, **cùng số tiền**, trả sau khi nợ | **12 cặp, mỗi cặp chỉ có đúng 1 ứng viên** (không mơ hồ) | Còn lại: 1 khoản nợ và 4 khoản trả không ghép được |
| 5 | Lần trả đã liên kết nhưng ít hơn nợ gốc | 0 | Không có ca "trả một phần mà bị đánh dấu Paid" |
| 6 | Lần trả đã liên kết và lớn hơn nợ gốc | 2 | Hợp lệ với luật mới (được trả dư): hiện "trả dư X" |
| 7 | Ví thường (không phải thẻ tín dụng) đang âm | 2 ví, cùng 1 tài khoản. Một ví tên là "Credit Card" nhưng **chưa bật cờ thẻ tín dụng** | Sau M2, 2 ví này không chi thêm được → Q19 |
| 8 | Giao dịch có số tiền = 0 | 1 (mô tả "Placeholder transaction because input was empty", do lỗi AI BUG-007) | Ràng buộc `amount > 0` sẽ làm migration lỗi → DECISIONS 2026-11-15 |
| 9 | Ví có số dư khác tổng giao dịch (phần nhập tay: số dư ban đầu, sửa trực tiếp) | 15 / 22 ví. Nhiều ví chỉ có số dư nhập tay, không có giao dịch nào | Nguyên tắc N1 → Q20 |
| 10 | Điểm âm trong lịch sử số dư của ví thường | 23 dòng | Khớp với (7). Q14 = A chỉ kiểm số dư cuối nên không ảnh hưởng |
| 11 | Đối tác trùng tên (không phân biệt hoa thường) | 1 | BUG-006, chưa xử lý trong M2 |
| 12 | Đối tác có nợ chưa trả theo **cả hai chiều** | 1 | Không ảnh hưởng: chiều được lưu cố định theo nợ gốc |
| 13 | Chuyển ví lỗi (thiếu ví đích hoặc chuyển cho chính nó) | 0 | |
| 14 | Lần trả không có đối tác | 0 | |
| 15 | Production đã có cột `source` chưa | Chưa | Migration `20260102000000` sẽ thêm |
