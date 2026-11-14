# BUG-LIST: danh sách bug

> Cách ghi: `docs/bugs/README.md`. Các bug dưới đây được ghi khi **đọc code** ngày 2026-11-14, chưa tái hiện bằng test.
> Những lỗi mà đợt đại tu sẽ sửa tận gốc (logic trả nợ, số dư âm, sửa số dư, đăng nhập) **không** ghi ở đây.
> Chúng nằm trong `docs/history/roadmap.md`, và sẽ được kiểm lại trong giai đoạn bug.

## Tổng hợp
| ID | Tiêu đề | Mức | Trạng thái | Khu vực | Nguồn |
|---|---|---|---|---|---|
| BUG-001 | AI tự chọn ví khi câu chat không nói ví, không báo cho người dùng | Trung bình | Mới | AI | Đọc code |
| BUG-002 | AI quy đổi `due_date` theo ngày UTC, lệch 1 ngày nếu chat trước 7h sáng | Thấp | Mới | AI | Đọc code |
| BUG-003 | Dashboard và Analytics không cập nhật ngay sau khi tạo giao dịch | Thấp | Mới | Dashboard, Analytics | Test vòng 4 |
| BUG-004 | Hai danh mục mặc định cùng tên "Khác" (thu và chi) gây chọn nhầm khi giao diện dùng chung | Thấp | Mới | Danh mục, AI | Đọc code |
| BUG-005 | Tính lại "số dư sau giao dịch" duyệt toàn bộ giao dịch của ví mỗi lần ghi, sẽ chậm dần | Thấp | Mới | DB | Đọc code |
| BUG-006 | Tên đối tác nợ không có ràng buộc unique trong DB, chỉ chặn ở client | Thấp | Mới | Nợ | Đọc code |

## Chi tiết

### BUG-001: AI tự chọn ví khi câu chat không nói ví
- Mức: Trung bình      - Trạng thái: Mới
- Khu vực: AI Assistant (`src/app/api/chat/route.ts`, prompt mục 3)      - Nguồn: đọc code
- Các bước tái hiện: 1. Có từ 2 ví trở lên. 2. Chat "mua bánh mì 20k".
- Mong đợi: thẻ xác nhận cho thấy rõ ví là **do app đoán** (hoặc dùng một ví mặc định do người dùng đặt), để không lưu nhầm ví.
- Thực tế: AI chọn ví "có khả năng nhất" hoặc ví đầu tiên, và thẻ hiện như thể người dùng đã chỉ định ví đó.
- Bằng chứng: chưa có test.

### BUG-002: `due_date` lệch ngày do dùng UTC
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: AI (`route.ts`, `new Date().toISOString()` trong prompt)      - Nguồn: đọc code
- Các bước tái hiện: 1. Lúc 6h sáng giờ Việt Nam (tức 23h hôm trước theo UTC), chat "vay Nam 500k mai trả".
- Mong đợi: hạn trả là ngày mai theo giờ Việt Nam.
- Thực tế (dự đoán): hạn trả là hôm nay.

### BUG-003: Dashboard và Analytics cập nhật trễ
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: Dashboard, Analytics      - Nguồn: test vòng 4 (`docs/archive/bug_list_and_changes_4.md`)
- Các bước tái hiện: 1. Tạo giao dịch. 2. Chuyển sang Dashboard hoặc Analytics.
- Mong đợi: số liệu mới hiện ngay.
- Thực tế: có độ trễ nhẹ trước khi cập nhật.

### BUG-004: Trùng tên danh mục "Khác"
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: Danh mục (`handle_new_user` trong `supabase/schema.sql`), AI map danh mục      - Nguồn: đọc code
- Thực tế: hai dòng "Khác" hiện giống nhau trong danh sách chọn dùng chung.

### BUG-005: Tính lại lịch sử số dư chậm dần
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: `recalculate_wallet_balances` (`supabase/migration_phase7_balance_history.sql`)      - Nguồn: đọc code
- Thực tế: mỗi lần thêm, sửa hoặc xóa một giao dịch đều cập nhật lại **mọi** giao dịch của ví đó. Chi phí tăng theo số giao dịch.

### BUG-006: Trùng tên đối tác nợ
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: `debt_partners`      - Nguồn: đọc code
- Thực tế: hai thao tác tạo cùng lúc (ví dụ AI và form) có thể tạo 2 đối tác cùng tên.
