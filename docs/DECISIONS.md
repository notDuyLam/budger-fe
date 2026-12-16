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
| 2026-11-15 | Mọi thao tác ghi tiền ở giao diện đi qua `src/lib/money.ts` (gọi hàm DB); bỏ hẳn kiểm tra số dư ở client | Một nguồn sự thật duy nhất là DB (N3). Lỗi DB được đổi thành câu tiếng Anh dễ hiểu và hiện bằng toast |
| 2026-11-15 | Form ghi tay: chọn "+ Add New Partner" rồi gõ tên thì lưu luôn, không hỏi lại "Create contact?". Thẻ AI vẫn hỏi lại vì tên do AI đoán | Người dùng đã tự gõ tên mới thì hỏi lại là thừa một bước (ưu tiên số 2: ghi nhanh). Đối tác được tạo cùng lúc với giao dịch |
| 2026-11-15 | Form trả nợ: thêm ô "Debt to repay" (mặc định khoản cũ nhất còn nợ), bỏ lựa chọn "đối tác mới"; khi sửa lần trả thì không đổi được khoản gốc | Spec debts.md. Đối tác mới chưa có khoản nợ nào để trả; đổi khoản gốc thì xóa rồi tạo lại (DECISIONS M2) |
| 2026-11-15 | Thẻ AI trả nợ: chọn khoản và xem trước cách chia ngay khi tạo thẻ; không có khoản phù hợp thì báo lỗi trên thẻ và khóa nút Save | D8. Không tạo khoản trả mồ côi; người dùng thấy rõ tiền sẽ vào khoản nào trước khi lưu |
| 2026-11-15 | Q21 trên thẻ AI: hiện thêm dòng "Borrowed X from Y (they paid)" có nút × để bỏ dòng này | Spec ai-assistant.md: người dùng xóa được một dòng trước khi Lưu |
| 2026-11-15 | Bấm vào dòng Adjustment trong lịch sử: chỉ cho xóa (kèm hướng dẫn sửa số dư ở thẻ ví), không mở form giao dịch | Form giao dịch không có loại ADJUSTMENT; sửa số dư đã có chỗ riêng |
| 2026-11-15 | Dashboard: tổng thu/chi tháng chỉ tính INCOME và EXPENSE (trước đây cộng cả cho vay và chuyển ví vào "chi") | Spec transactions.md "Báo cáo thu chi chỉ tính INCOME và EXPENSE" |
| 2026-11-15 | Sửa số dư ví: ghi ADJUSTMENT trước, rồi mới cập nhật tên/cờ của ví. Có ô "Adjustment note" hiện khi số dư thay đổi | Để "đưa ví về ≥ 0 rồi tắt cờ thẻ tín dụng" chạy trong một lần lưu; spec cho phép ghi chú điều chỉnh |
| 2026-11-15 | "Seed demo data" ở Dashboard tạo ví bằng số dư ban đầu (Initial balance) thay cho các khoản "Starting Balance" ghi thành thu nhập | Khoản thu giả làm sai báo cáo thu chi |
| 2026-11-15 | E2E mỗi test tạo một user riêng; kiểm số dư đọc thẳng từ DB local và kiểm N1 (số dư = tổng giao dịch) ở cuối mỗi luồng. Gemini được mock bằng `page.route("/api/chat")` | Chạy song song mobile/PC không đụng dữ liệu nhau; so số dư kỳ vọng ở mọi bước (luật bug-hunt) |
| 2026-11-15 | Thêm `data-testid` ở vài nút và prop `testId` cho `Select` | Selector E2E ổn định, không phụ thuộc chữ hiển thị |
| 2026-11-16 | Sửa theo reviewer M3 (không đổi DB): (#1) bật cờ thẻ tín dụng thì đổi cờ trước rồi mới điều chỉnh số dư; (#2) ví thường đang âm vẫn sửa tên và điều chỉnh tăng được, ô số dư hiện đúng dấu trừ; (#4) lỗi không có mã hiện câu chung chung, lỗi tràn số / sai định dạng / mất mạng có câu riêng, lỗi Gemini không lộ ra giao diện; (#5) `due_date` không phải ngày YYYY-MM-DD có thật thì bỏ; (#7) AI chỉ chọn trong ví không ẩn; (#8) thẻ AI không đọc được số tiền thì khóa Save và báo ngay trên thẻ | Không có mục mức cao. #3 (lưu trùng khi mất phản hồi) cần đổi DB nên ghi BUG-015, hỏi ở cuối B2; các mục thấp còn lại ghi BUG-016 đến BUG-020 |
| 2026-11-16 | M4: proxy bảo vệ mọi route trừ `/`, `/login`, `/api/*`, file tĩnh; chỉ đọc `exp` của JWT trong cookie (không gọi mạng) | Spec auth-account.md. Không làm chậm mỗi lần chuyển trang; dữ liệu vẫn do RLS bảo vệ |
| 2026-11-16 | M4: token hết hạn vẫn vào được `/login`; trang login thấy phiên còn làm mới được thì tự quay về trang cũ (`?redirect=`) | Access token chỉ sống 1 giờ. Không có bước này thì quay lại app sau 1 giờ sẽ bị bắt đăng nhập lại dù phiên còn (A5) |
| 2026-11-16 | M4: tham số `redirect` chỉ nhận đường dẫn nội bộ (bắt đầu bằng `/`, không phải `//`, không phải `/login`) | Chặn lợi dụng link đăng nhập để chuyển người dùng sang trang ngoài |
| 2026-11-16 | M4: `/api/chat`, `/api/suggest-icon` gọi `supabase.auth.getUser(token)` bằng anon key, trả 401 khi thiếu hoặc sai token; client gửi `Authorization: Bearer` qua hàm `authHeaders()` | Spec auth-account.md. Không cần service role cho việc xác thực |
| 2026-11-16 | M4: E2E A4 kiểm "đã qua xác thực" bằng request thiếu nội dung (nhận 400) thay vì gọi Gemini thật | Không tốn quota, không gửi dữ liệu ra ngoài khi test |
| 2026-11-16 | Người dùng yêu cầu: agent không chạy test cần Docker (pgTAP, Playwright); cần kiểm thì viết kịch bản thủ công để người dùng chạy | Dev server + Docker làm máy hết RAM (E2E lần cuối của M3/M4 không chạy được). Lần chạy cuối có kết quả: pgTAP 163/163 (2026-11-16), E2E 12/12 (trước khi sửa theo reviewer M3) |
| 2026-12-07 | Có project Supabase **staging** riêng (người dùng tạo). Thông tin nằm trong `.env.staging` (không commit). Schema đẩy bằng `supabase db push --db-url` (không `link`, không `--linked`) | Test giao diện thật mà không cần Docker, không chạm production |
| 2026-12-07 | E2E chạy với staging qua `E2E_TARGET=staging`; `e2e/local-env.ts` dừng nếu URL hoặc key trùng `.env.local`; trình duyệt chỉ được gọi đúng host staging | Hai lớp chặn để E2E không bao giờ chạy vào production |
| 2026-12-07 | Server của E2E là bản build (`next build && next start`) thay cho `next dev` | `next dev` để lại 845 worker, 9 GB RAM (BUG-026) |
| 2026-12-07 | Test tái hiện bug đặt trong `e2e/bugs.spec.ts`, bug chưa sửa thì đánh dấu `test.fail` | Bộ test vẫn xanh, sửa xong chỉ cần bỏ một dòng |
| 2026-12-07 | Chốt chặn E2E so staging với `PRODUCTION_SUPABASE_URL` trong `.env.staging` (thay vì so với `.env.local`) | Người dùng đã đổi `.env.local` sang staging để chạy dev; chốt cũ báo nhầm |
| 2026-12-07 | BUG-021 sửa ở `AuthProvider` (giữ object `user` khi cùng id), không sửa từng trang | Một chỗ sửa cho cả 5 trang; quay lại tab không còn tải lại toàn bộ dữ liệu |
| 2026-12-07 | Lỗi AI: server trả `code`, client dịch thành câu qua `aiErrorMessage` | Câu hiển thị không phụ thuộc chữ của Gemini; test được bằng Vitest |
| 2026-12-07 | Hộp hỏi lại giao dịch lớn là modal riêng (z cao hơn form), không dùng toast confirm | Người dùng yêu cầu "modal nhấn mạnh"; toast dễ bị bỏ qua |
| 2026-12-07 | Cờ ví sinh lời chỉ bật trong form sửa ví; ngày cập nhật gần nhất lấy từ ADJUSTMENT, không thêm cột ngày | Không phải đổi chữ ký hàm `create_wallet`; ít dữ liệu phải giữ đồng bộ |
| 2026-12-07 | `Select` có thêm prop `disabled` | Thay ô chọn HTML gốc "Debt to repay" (phải khóa khi sửa) |
| 2026-12-07 | BUG-015: thêm hàm `save_transaction(JSONB, UUID)` bọc quanh hàm cũ thay vì sửa thân hàm cũ | Không đụng logic tiền đã có 163 test pgTAP; client cũ gọi 1 tham số vẫn chạy |
| 2026-12-07 | BUG-015: mã lần lưu do `saveTransactions` tự quản lý (dùng lại chỉ khi gửi lại đúng nội dung sau lỗi mạng) | Mọi nơi gọi lưu đều được chống trùng; sửa nội dung thì là lần lưu mới, không bị trả nhầm kết quả cũ |
| 2026-12-07 | BUG-010: ví chỉ có dòng ADJUSTMENT vẫn xóa được | Tạo ví nhầm kèm số dư ban đầu thì xóa được; không ảnh hưởng ví khác |
| 2026-12-07 | Nút "Show hidden" trên Dashboard hiện cả ví ẩn lẫn ví che số dư, không lưu trạng thái (tải lại là che lại) | Hai loại đều hiện `••••••` giống nhau nên người dùng coi là một; không lưu để người đứng cạnh không vô tình thấy số dư khi mở app |
| 2026-12-07 | Form ví chỉ giữ "Hide Wallet", bỏ "Mask Balance" (người dùng yêu cầu giữ một) | "Hide Wallet" làm được nhiều hơn (che số, loại khỏi tổng, cất ví không xóa được). Production 0 ví che số dư nên không đổi dữ liệu; cột DB giữ nguyên, không migration |
| 2026-12-08 | Làm đồng bộ ngân hàng trên nhánh `bank-sync` tách từ `overhaul` (= `main` + docs) | Giữ `overhaul` cho bug Thấp còn lại; không đụng `main` |
| 2026-12-08 | Lệnh Supabase cho staging luôn ghi rõ `--project-ref hqqnqbuwowcnuudhmphg` (hoặc `--db-url` staging) | CLI trên máy đang `link` với production; quên tham số là chạm production |
| 2026-12-09 | S0 không gọi reviewer riêng, gộp vào review cuối S1 | S0 chỉ chuyển code về và dọn, không đổi hành vi, chưa chạy ở đâu |
| 2026-12-09 | Tạm thời: RLS bật nhưng không có policy cho 2 bảng thông báo (chỉ service role) cho tới S1 | Bỏ policy cũ cho mọi user đọc mọi thông báo (D2) |
| 2026-12-15 | Khớp giao dịch tự ghi theo **ảnh hưởng lên ví** (cùng ví, cùng chiều, cùng số tiền), gồm cả chuyển ví (mỗi phía khớp một thông báo); không khớp dòng ADJUSTMENT | Q25 "cùng loại" mở rộng cho đúng thực tế: chuyển VCB → MoMo tạo 2 thông báo, cả hai phải khớp 1 dòng TRANSFER, nếu không ví MoMo bị cộng 2 lần |
| 2026-12-15 | Phía ví đã khớp được ghi ở `raw_notifications.wallet_id` (thêm cột), `bank_matched_at` chỉ để hiện nhãn | Một dòng chuyển ví cần khớp 2 lần (2 ví); một cột thời gian không đủ |
| 2026-12-15 | Giao dịch tạo từ thông báo lấy thời điểm = lúc nhận thông báo | Xử lý lại thông báo cũ thì giao dịch vẫn nằm đúng chỗ trong lịch sử |
| 2026-12-15 | Thông báo `pending` cũ (thu ở S1) chỉ được xử lý khi người dùng bấm "Process waiting" hoặc lưu mẫu mới, không tự chạy | BUG-035: tránh ghi tiền hàng loạt khi chưa ai để ý |
| 2026-12-16 | Lỗi lúc áp mẫu/ghi tiền: edge function trả 500 (đúng spec), thông báo giữ `pending` | Reviewer S2 #3: trả 200 thì lỗi bị im lặng; gửi lại đã có chống trùng |
| 2026-12-15 | `npm run dev:staging` = build + start cổng 3001 qua `scripts/dev-staging.mjs`, tự dừng nếu trùng production | `node --env-file` không truyền được xuống worker của Next; không dùng `next dev` (BUG-026) |
| 2026-12-15 | tsconfig bật `allowImportingTsExtensions` | Code dùng chung với Deno phải import có đuôi `.ts` |
| 2026-12-15 | Cách gửi khuyên dùng đổi sang `text/plain` + `?app=` | Content Body của MacroDroid chỉ có một ô văn bản; gõ tay dạng form thì dấu `+` (VCB `+500,000`) bị đọc thành dấu cách |
| 2026-12-09 | `notify` nhận cả form lẫn JSON; body hỏng vẫn lưu nguyên văn kèm lý do | MacroDroid không escape dấu `"` khi ghép JSON; form được mã hóa tự động. Không để mất thông báo |
| 2026-12-09 | Đổi nút chuông giả trên Header thành lối vào màn Bank Sync | BottomNav mobile đã đủ 5 mục; Sidebar chỉ có trên PC |
| 2026-12-09 | Edge function import `npm:@supabase/supabase-js@2` trực tiếp, bỏ `deno.json` | Deploy `--use-api` không đọc import map ở thư mục cha |
| 2026-12-08 | Phần bóc tách (mẫu) viết TypeScript thuần trong `supabase/functions/_shared/`, test bằng Vitest | Agent chạy được không cần Deno; edge function import lại đúng file đó |
| 2026-12-16 | Chạy pgTAP trên staging bằng script Node (`npm run test:db:staging`, thêm devDependency `pg`), không qua Supabase CLI | `supabase test db` luôn cần Docker; script chỉ chạy file tự bọc `begin; ... rollback;`, chặn nếu DB không phải staging |
| 2026-12-16 | Hỏi trùng Q39 nằm ở trang Transactions (`saveWithTwinCheck`), tra bằng truy vấn đọc thường, lỗi thì bỏ qua | Không thêm hàm DB; không để bước kiểm tra phụ chặn việc ghi chép |
| 2026-12-16 | Đổi danh mục trên thẻ tóm tắt đi qua `save_transaction` (giữ số tiền, ví, loại) | Đúng luật mọi ghi giao dịch qua money.ts; cùng số tiền nên trigger không kiểm số dư âm lại |
| 2026-12-16 | Sửa pgTAP 008: đếm dòng theo user A thay vì cả bảng | Test cũ chỉ đúng trên DB trống; staging có dữ liệu E2E |
| 2026-12-16 | Cảnh báo lệch số dư tính lúc hiển thị, chỉ khi giao dịch của thông báo vẫn là giao dịch mới nhất của ví; Fix gợi ý đúng số dư ngân hàng | Độ lệch lưu sẵn (`balance_diff`) bị cũ khi anh ghi bù/sửa sau đó, nút Fix sẽ gợi ý sai (reviewer S3 #1) |
| 2026-12-16 | Cảnh báo ví âm = ví thường đang âm và có thông báo ghi vào ví đó (không lưu cờ "âm" trên dòng thông báo như spec cũ) | Đơn giản, không sửa DB; ví thường chỉ âm được do đồng bộ (DB chặn ghi tay). Dữ liệu cũ âm sẵn (Q14) có thể bị cảnh báo nhầm, chấp nhận (reviewer S3 #8) |
| 2026-12-16 | Form sửa ví đọc lại số dư trước khi ghi điều chỉnh, đổi rồi thì từ chối | Không xóa tác dụng khoản ngân hàng vừa ghi trong lúc form mở (reviewer S3 #2); đóng hẳn cần hàm DB nhận số dư cũ |
| 2026-12-16 | "Process waiting" chạy theo đợt 20 giây, trình duyệt gọi tiếp tối đa 50 lần | BUG-040: không vượt giờ chạy của Vercel |
| 2026-12-16 | Gộp `bank-sync` vào `overhaul` (fast-forward), tiếp tục làm trên `overhaul`; chưa đụng `main` | Người dùng yêu cầu gộp; production để sau |
| 2026-12-17 | BUG-037: giới hạn 60 thông báo/phút/tài khoản ở edge function, vượt thì 429 không lưu | Chặn ghi rác khi lộ khóa; điện thoại thật chỉ vài thông báo/phút |
| 2026-12-17 | BUG-041: kiểm trùng lần 2 ở app sau khi lưu, không khóa chung trong DB | Khóa chỉ xử được một chiều; kiểm lại phủ cả hai thứ tự, không đổi save_transaction |
| 2026-12-17 | Đổi danh mục/mô tả qua `update_transaction_details`; sửa số dư gửi kèm số dư đang thấy | Đóng hẳn 2 khe "đọc rồi ghi" (reviewer S2b #1, S3 #2) |
| 2026-12-17 | S4: chạy migration production TRƯỚC khi merge `main` | Bản web mới gọi hàm/tham số DB mới (reviewer #4) |
| 2026-12-18 | Sắp xếp ví: cột `wallets.sort_order` + hàm `reorder_wallets` (anh duyệt); kéo thả bằng @dnd-kit, chỉ bật ở chế độ Reorder | Thứ tự giống nhau trên mọi máy; @dnd-kit kéo được bằng ngón tay và bàn phím; chế độ riêng để chạm vào ví vẫn mở form |
| 2026-12-18 | `dev:staging` build vào `.next-staging` (biến `NEXT_DIST_DIR`) | Build của test E2E ghi đè `.next` làm hỏng app staging đang chạy (BUG-042) |
| 2026-12-18 | Chuyển `owner-sync@budger.local` (khóa MacroDroid + 12 thông báo thật) sang tài khoản gmail chính trước khi xóa tài khoản test | MacroDroid chạy tiếp không cần đổi gì; thông báo thật không mất |
| 2026-12-18 | E2E `globalTeardown` xóa mọi tài khoản `@budger.local` sau mỗi lần chạy | Staging giờ là DB chính (Q43): không để rác lại |
