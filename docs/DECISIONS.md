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
| 2026-11-15 | Ghim Supabase CLI 2.119.0 (devDependency), chưa lên 3.x | Trùng bản CLI đã dùng trong repo (`supabase/.temp`). Bản 3.x là major mới, tránh rủi ro không cần thiết |
| 2026-11-15 | Luật lint tạm: không được tăng thêm lỗi lint, file mới hoặc file được tách ra phải sạch. 63 lỗi cũ đưa vào BACKLOG K3 | Lint đã fail từ trước đại tu. Sửa hết ngay sẽ đụng vào các page lớn ngoài phạm vi |
| 2026-11-15 | Tách hàm đọc/chuẩn hóa kết quả AI từ `api/chat/route.ts` sang `src/lib/ai/normalize-transaction.ts`, không đổi hành vi | Route của Next không export được hàm phụ, phải tách ra mới test được |
| 2026-11-15 | E2E lấy key Supabase local qua `supabase status` và tự chặn nếu URL không phải localhost | Bảo đảm test không bao giờ ghi vào production (luật bug-hunt) |
| 2026-11-15 | Commit luôn dòng `@types/deno` trong package.json (do phần đồng bộ ngân hàng thêm vào) | Chỉ là gói kiểu dữ liệu cho dev, vô hại. Tách riêng khỏi package-lock thì dễ làm hỏng lock file |
| 2026-11-15 | Các test ghi lại hành vi sai hiện tại được đặt tên "HIỆN TẠI (BUG-xxx)" (Vitest), hoặc đánh dấu `todo` (pgTAP) | Bộ test vẫn xanh nhưng lỗi đã biết vẫn hiện rõ, và sẽ đổi khi sửa bug |
| 2026-11-15 | Thêm migration `20260102000000_transactions_source.sql` (cột `source`, IF NOT EXISTS) | Logic tiền ở M2 cần cột này, mà nó chỉ có trong migration đồng bộ ngân hàng chưa commit (reviewer M1). Chạy lại trên production vẫn an toàn |
| 2026-11-15 | E2E có thêm lớp chặn mọi request tới `*.supabase.co`, và dừng nếu thiếu key local | Góp ý của reviewer M1: phòng trường hợp CLI đổi tên biến hoặc cache cũ còn giữ URL production |
| 2026-11-15 | Cất code đồng bộ ngân hàng sang nhánh `bank-sync-wip` gồm 19 file; giữ lại `.claude/skills/`, `.vscode/`, `skills-lock.json` (đồ của agent và editor, không thuộc tính năng) | Q12 = A. Chỉ cất đúng file của tính năng |
| 2026-11-15 | Xóa thư mục cache `.next/dev/types` sau khi cất code | Next sinh sẵn kiểu cho các trang cũ (`/templates`) nên build báo lỗi; đây là cache, không phải mã nguồn |
| 2026-11-15 | Mốc lint mới: **58 lỗi** (trước là 63) | 5 lỗi nằm trong code đồng bộ ngân hàng đã cất đi. Luật "không tăng thêm lỗi" tính theo mốc 58 |
| 2026-11-15 | Truy vấn production chạy qua `supabase db query --linked`, mỗi file là một câu SELECT duy nhất, chạy trên local trước. Lưu ở `supabase/checks/` | Q15 = A "CHỈ ĐỌC". Một câu SELECT thuần không thể ghi dữ liệu. Lưu lại để chạy lại trước khi triển khai |
| 2026-11-15 | Báo cáo dữ liệu production trong repo chỉ ghi số đếm, không ghi tên đối tác, mô tả hay số tiền | Repo nằm trên GitHub, có thể công khai |
| 2026-11-15 | `amount > 0` và "lần trả phải trỏ tới khoản nợ" kiểm trong trigger `tx_before_write`, không dùng CHECK (kể cả `NOT VALID`). _Thay cho dòng cũ "thêm bằng NOT VALID"_ | Production có 1 dòng 0đ và 16 khoản trả mồ côi. CHECK NOT VALID vẫn kiểm lại mọi dòng bị UPDATE, nên migration lỗi (test 005 phát hiện). Trigger áp cho mọi dòng ghi mới và mọi lần đổi số tiền, không cần xóa dữ liệu |
| 2026-11-15 | Không cho đổi loại hoặc đối tác của một khoản nợ đã có lần trả; sửa lần trả sang nợ khác thì xử lý như xóa rồi tạo mới; chặn bấm Lưu 2 lần | Đã báo ở Intake. Giữ "chiều tiền" của các lần trả luôn khớp với nợ gốc (N2) |
| 2026-11-15 | Bộ câu mẫu AI: lệnh riêng `test:ai`, có cache theo (prompt + câu), dừng khi gặp 429, chấm chặt trường tiền và chấm lỏng danh mục | Q16 yêu cầu tối ưu quota. Chi tiết ở `reference/ai-samples.md` |
| 2026-11-15 | Hàm `save_transaction` nhận **một danh sách dòng** (thường 1 dòng; 2 dòng cho ca trả hộ Q21; nhiều dòng khi chia khoản trả Q11), ghi tất cả trong một transaction | Q21 cần lưu 2 dòng cùng lúc; Q11 vốn đã cần nhiều dòng. Một hàm cho mọi trường hợp, đúng nguyên tắc N3 |
| 2026-11-15 | Migration với khoản trả mồ côi: `direction` lấy theo đúng chiều trigger cũ đang áp (khoản PENDING mới nhất của đối tác, không có thì −1) | Q18-Q20: dữ liệu test, chỉ cần chạy được; giữ đúng chiều cũ thì số dư và lịch sử không đổi |
| 2026-11-15 | Thêm hàm `create_wallet` (ngoài 3 hàm trong ARCHITECTURE 2.2) | Spec "tạo ví kèm số dư ban đầu trong cùng một transaction" cần một hàm; client không còn quyền ghi `balance` |
| 2026-11-15 | Hàm `plan_repayment` là nguồn duy nhất của cách chia khoản trả (Q11); `save_transaction` dùng nó khi lưu, giao diện dùng nó để xem trước | Thẻ xác nhận và dữ liệu thật luôn chia giống nhau |
| 2026-11-15 | `transactions.created_at` mặc định `clock_timestamp()` thay cho `now()` | Các dòng ghi trong cùng một lần lưu (Q21, Q11) giữ đúng thứ tự, lịch sử số dư không phụ thuộc id ngẫu nhiên (test 004 phát hiện) |
| 2026-11-15 | Trạng thái nợ do trigger tính; client gửi `status` cũng bị bỏ qua | Không giả mạo được "Paid" (spec debts.md) |
| 2026-11-15 | Trigger chặn role `authenticated` tự gắn `source = notification` | Nhãn này được miễn kiểm tra số dư âm; chỉ service role (đồng bộ ngân hàng) được dùng |
| 2026-11-15 | M2 chỉ đổi DB. Trên local, giao diện cũ (sửa số dư ví, trả nợ) sẽ lỗi cho tới khi M3 nối vào hàm DB | Không có gì được deploy giữa M2 và M3; tách mốc giúp test logic tiền độc lập |
| 2026-11-15 | Thay test `001_current_balance_behavior` (hành vi cũ) bằng `001_rls_security`; logic tiền chuyển sang test 002-005 | Luồng cũ (insert trả nợ rồi cập nhật nợ gốc) không còn hợp lệ. Test D4 `todo` thành test thường trong 003 |
| 2026-11-15 | Diễn tập migration M2 trên bản sao dữ liệu production ở local: dump **chỉ schema public** (không email, mật khẩu), xóa file dump ngay sau khi xong | Q15 = A "chỉ đọc". Kết quả: 22 ví không đổi số dư, 103 giao dịch, lịch sử số dư không đổi dòng nào |
| 2026-11-15 | Sửa theo reviewer M2: (#1) đổi khoản gốc của lần trả cũng cập nhật số dư; (#2) khoản nợ đã có lần trả không đổi sang bất kỳ loại nào; (#3) `save_transaction` ghi dòng tiền vào trước; (#5) xóa tài khoản bỏ qua kiểm tra nghiệp vụ; (#6) số tiền phải là số nguyên VND, không NaN; (#7) người dùng sửa dòng đồng bộ vẫn bị kiểm số dư âm; (#8) không lật được chiều khoản trả mồ côi; (#9a) khóa các khoản nợ của đối tác khi chia khoản trả; (#10) chỉ ghi các dòng lịch sử thật sự đổi; (#11) dòng cũ thiếu dữ liệu không chặn thao tác khác | Có test hồi quy ở `supabase/tests/006_review_m2_fixes.sql` |
| 2026-11-15 | DB chỉ nhận số tiền nguyên VND (không số lẻ) cho dòng mới và mọi lần đổi số tiền | Spec "giao diện chỉ nhận số nguyên VND"; chặn luôn NaN (reviewer #6) |
| 2026-11-15 | Migration gán `source = 'manual'` cho các dòng đang NULL | Reviewer #12. Vô hại: NULL trước đây cũng được hiểu là ghi tay |
| 2026-11-15 | Giữ hàm `_migrate_legacy_money_data` trong DB (để test 005 dùng) nhưng thu hồi quyền gọi của cả `service_role` | Reviewer #12: hàm tắt trigger toàn bảng, không ai ngoài chủ DB được gọi |
