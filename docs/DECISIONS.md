# DECISIONS: nhật ký quyết định nhỏ do agent tự đưa ra

> Định dạng: `| YYYY-MM-DD | quyết định | 1 dòng lý do |`. Mới nhất ở dưới cùng. Quyết định lớn thì không ghi ở đây mà vào ARCHITECTURE.md (cần người dùng duyệt).

| Ngày | Quyết định | Lý do |
|---|---|---|
| 2026-11-14 | Chuyển 6 file docs cũ vào `docs/archive/` nguyên văn, không sửa | Giữ lịch sử và bằng chứng. Nội dung còn hiệu lực đã được gộp vào hệ thống docs mới |
| 2026-11-14 | Mỗi tính năng một file trong `docs/product/features/`, gồm 3 mục: Hiện trạng, Spec (để trống chờ Intake), Vấn đề đã biết | Mỗi file vừa là mô tả hiện trạng vừa là chỗ viết spec sau này, tránh tách thành hai nơi |
| 2026-11-14 | Khi các doc cũ mâu thuẫn, lấy **code hiện tại** làm sự thật và ghi phần bị thay thế vào `docs/history/changelog.md` | Code là thứ đang chạy thật. Các yêu cầu cũ được ghi lại để tra cứu |
| 2026-11-14 | Viết ARCHITECTURE.md theo hiện trạng, gắn nhãn "CHƯA CHỐT" ở từng mục thay vì để trống | Người dùng chỉ cần duyệt "ok" từng mục, không phải mô tả lại từ đầu |
| 2026-11-14 | Bỏ phần "cấu trúc thư mục" trong PRD cũ, không đưa vào tài liệu mới | Code thực tế không có thư mục `features/`. Cấu trúc thư mục thì đọc từ code, không cần tài liệu |
| 2026-11-14 | Đồng bộ ngân hàng ngoài phạm vi đại tu, nên phần của Q2, Q5, Q6 dành riêng cho nó được hoãn vào `BACKLOG.md` | Người dùng yêu cầu không làm tính năng này lúc này. Code của nó chưa commit nên chưa được deploy lên Vercel |
| 2026-11-14 | Làm đại tu trên nhánh `overhaul`, chỉ merge vào `main` khi nghiệm thu | Vercel tự deploy `main`, và DB mới cần frontend mới deploy cùng lúc |
| 2026-11-14 | Bộ công cụ test: Vitest (TS), pgTAP qua `supabase test db` (DB), Playwright (E2E) | Logic tiền nằm trong trigger nên phải test ở tầng DB. Máy đã có Docker cho Supabase local |
| 2026-11-14 | Bug ghi ở `docs/bugs/` (danh sách, kiểm lại bug cũ, nhật ký test). BACKLOG chỉ còn việc hoãn và tính năng chờ | Tách bug khỏi backlog để giai đoạn bug có một nơi duy nhất để theo dõi |
| 2026-11-14 | Đề xuất trong spec: hướng tiền lưu bằng cột `direction` (thay vì tách thành loại giao dịch mới hay dùng số âm) | `amount` luôn dương như hiện tại, và trigger không cần tra dòng khác. Đây là thiết kế chi tiết, chờ duyệt ở Q10 |
| 2026-11-15 | Trả dư: phần dư gắn vào khoản nợ cuối cùng (hiện "trả dư X"), không tạo nợ ngược chiều, không tính vào báo cáo thu chi | Cách hiểu đơn giản nhất cho yêu cầu "trả thêm để cảm ơn". Không cần cột mới; nếu muốn tính phần dư là chi hoặc thu thì đổi được sau |
