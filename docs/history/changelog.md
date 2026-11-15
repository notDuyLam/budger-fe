# Changelog: lịch sử phát triển

> Ghi theo thứ tự thời gian, mới nhất ở trên cùng. Báo cáo mốc của đợt đại tu sẽ được thêm vào đây
> (mẫu ở `.claude/rules/spec-workflow.md` mục 5).
> Bản gốc của các tài liệu cũ nằm ở `docs/archive/`.

---

## 2026-11-15: Báo cáo mốc M2 (logic tiền trong DB)

**Đã làm**
- Số dư ví giờ chỉ thay đổi qua giao dịch. Mỗi giao dịch tự quyết định nó cộng hay trừ bao nhiêu, không còn "đoán" dựa vào giao dịch khác.
  Lỗi cũ "sửa số tiền trả nợ làm lệch ví" (D4) đã hết.
- Trả nợ từng phần: một khoản nợ nhận nhiều lần trả, tự chuyển "Paid" khi trả đủ và quay lại "chưa trả" khi xóa/sửa bớt. Trả lớn hơn số còn
  nợ thì tự chia vào các khoản cũ của cùng người (Q11), dư thì ghi "trả dư" (Q10).
- DB chặn ví thường xuống âm (thẻ tín dụng thì được). Ví đang âm vẫn nhận được tiền vào (Q14).
- Sửa số dư ví và tạo ví có số dư ban đầu đều ghi thành dòng "Adjustment" (Q3). Giao diện không còn ghi thẳng số dư được.
- Lưu nhiều dòng trong một lần bấm (chuẩn bị cho "nợ Bảo 30k tiền bánh mì", Q21): thành công hết hoặc không có gì thay đổi.
- Chặn ghi giao dịch vào ví, danh mục, đối tác của người khác; chặn số tiền 0, âm, số lẻ, NaN.
- Chuyển dữ liệu cũ: **đã diễn tập trên bản sao dữ liệu production ở máy local** (chỉ đọc production): 22 ví giữ nguyên số dư từng đồng,
  103 giao dịch đủ, lịch sử số dư không đổi dòng nào, 13 khoản nợ test "Paid" không có lần trả được mở lại (Q13). Chưa chạy gì lên production.
- Giao diện **chưa** được nối vào các hàm mới (việc của M3). Trên máy local, sửa số dư ví và trả nợ từ giao diện cũ sẽ báo lỗi cho tới M3.

**Kết quả test**
- pgTAP: **163/163 pass** (6 nhóm: phân quyền, giao dịch T1-T10, nợ D1-D7 và D6b, điều chỉnh số dư, chuyển dữ liệu cũ, các lỗi reviewer tìm ra).
- Vitest 9/9, Playwright 4/4 (mobile + PC), build pass, lint 58 lỗi (không tăng).
- Không chạy được trong pgTAP: test hai thao tác **đồng thời thật** (cần hai phiên). Logic dựa vào khóa dòng của Postgres; sẽ thử ở B2.

**Phát hiện trong lúc làm**
- Test chuyển dữ liệu cũ bắt được 2 lỗi mà nếu không có thì **migration sẽ hỏng khi chạy lên production** (do 16 khoản trả mồ côi và
  1 giao dịch 0đ trong dữ liệu test). Đã đổi cách kiểm sang trigger (DECISIONS).
- Các dòng ghi trong cùng một lần lưu từng bị xếp thứ tự ngẫu nhiên trong lịch sử; đã sửa (`clock_timestamp`).

**Reviewer** (13 mục: 1 cao, 5 trung bình, 7 thấp)
- Cao #1 (đổi khoản gốc của lần trả bằng lệnh UPDATE thẳng thì số dư không cập nhật): **đã sửa**, có test.
- Trung bình: #2 lách khóa đổi loại khoản nợ, #3 ca trả hộ bị chặn khi ví ít tiền, #5 không xóa được tài khoản, #6 số tiền NaN: **đã sửa**, có test.
  #4 xóa ví có giao dịch: **chưa sửa**, cần anh chốt luật (ghi vào BUG-010, sẽ đưa phương án ở cuối B2).
- Thấp: #7, #8, #9a, #10, #11 (một phần), #12, #13 **đã sửa**. #9b, #9c, #9d, #11 (chuyển ví mất ví đích) ghi thành BUG-011 đến BUG-014.

**Quyết định mới:** `docs/DECISIONS.md` các dòng 2026-11-15 từ "amount > 0 và lần trả phải trỏ tới khoản nợ" trở xuống
(thêm hàm `create_wallet`, `plan_repayment`, số tiền phải là số nguyên VND, xóa tài khoản bỏ qua kiểm tra…).

**Câu hỏi cần anh trả lời:** không có. (Luật xóa ví sẽ hỏi gộp ở cuối B2, BUG-010.)

**Rủi ro còn lại**
- Giữa M2 và M3, giao diện local chưa dùng được các luồng sửa số dư và trả nợ (không ảnh hưởng production).
- Đồng thời thật chưa được test tự động.
- Xóa ví đang có giao dịch nợ hoặc chuyển ví có thể bị DB từ chối với thông báo khó hiểu (BUG-010).

## 2026-11-15: Đóng M1, so baseline với production (Q9)
- Anh đã liên kết project. Mình chỉ chạy lệnh **đọc** (dump schema, liệt kê edge function), không ghi gì lên production.
- **Kết quả: baseline khớp production.** Mọi bảng, hàm, trigger (kể cả trigger tạo dữ liệu mặc định khi đăng ký), RLS đều giống.
  Khác biệt duy nhất là thứ tự một cột và một dòng chú thích, không ảnh hưởng gì.
- Phát hiện thêm: production **chưa có** cột `source`. Migration `transactions_source` đã chuẩn bị sẵn sẽ thêm nó lúc triển khai.
- Đồng bộ ngân hàng **chưa từng được deploy**: production không có 2 bảng của nó và không có edge function nào.
- M1 hoàn tất.

## 2026-11-15: Báo cáo mốc M1 (nền móng test và migration)
**Đã làm**
- Dựng được DB thử nghiệm trên máy (Docker). Toàn bộ test chạy trên DB này, không bao giờ chạm dữ liệu thật.
- Gộp các file SQL chạy tay thành một migration "baseline". Từ giờ mọi thay đổi DB đều đi qua thư mục migration.
  Baseline hiện là bản **tạm**, dựng lại từ các file trong repo, và sẽ được so với production khi có quyền (Q9).
- Có đủ 3 loại test tự động: test DB (pgTAP), test logic (Vitest), test giao diện chạy trên trình duyệt thật ở cỡ mobile và PC (Playwright).
- Các test đầu tiên ghi lại cách app tính tiền **hiện tại**, làm lưới an toàn trước khi sửa logic tiền ở M2.

**Kết quả test**
- DB: 22/22 pass. Riêng 1 test được đánh dấu "lỗi đã biết": **D4 xác nhận có thật**. Sửa số tiền lần trả nợ 100k thành 120k
  thì ví lệch 40k (ra 930k, đúng phải là 970k). M2 sẽ sửa lỗi này.
- Logic AI: 9/9 pass. Phát hiện 3 bug mới: BUG-007 (số tiền lỗi thành 0đ), BUG-008 (loại lạ thành Chi), BUG-009 (danh mục lạ thành danh mục đầu tiên).
- Giao diện: 4/4 pass (đăng nhập, chặn khi chưa đăng nhập, ở cả mobile và PC). Build pass.
- Lint: 63 lỗi có từ trước đại tu, không tăng thêm (BACKLOG K3).

**Reviewer:** không có vấn đề mức cao. Đã xử lý 3 vấn đề mức trung bình: cột `source` thành migration riêng; tài liệu cách đẩy
baseline lên production an toàn; thêm đối chứng cho test RLS. Đã xử lý các vấn đề mức thấp: chặn E2E gọi Supabase cloud, kiểm
key local, cảnh báo lệnh `--linked`, sắp thứ tự test theo thời gian, test thêm xóa chuyển ví và xóa lần trả nợ.
Còn lại 1 mục, chờ Q9: so baseline với production.

**Quyết định mới:** xem DECISIONS ngày 2026-11-15 (ghim CLI, luật lint tạm, tách hàm AI, chặn E2E, cột source).
**Câu hỏi chờ anh:** Q9 (liên kết project để dump schema).
**Rủi ro:** baseline có thể khác production ở chi tiết nhỏ (thứ tự cột, kiểu của `is_balance_masked`). Sẽ biết khi có Q9.

## 2026-11-15: Chốt thiết kế đại tu
- Người dùng duyệt Q10 (ARCHITECTURE 2-5, spec, roadmap) với một chỉnh sửa: được trả nợ dư. Q11 = A.
- Spec Nợ được cập nhật: chia khoản trả lần lượt từ khoản cũ nhất, phần dư gắn vào khoản cuối.
- Q9: người dùng đã đăng nhập Supabase CLI. Còn chờ liên kết project (bước cần mật khẩu DB, người dùng tự gõ).

## 2026-11-14: Intake đợt đại tu
- Người dùng trả lời Q1-Q8: chốt Stack (ARCHITECTURE mục 1); chọn phương án A cho Q2-Q8.
- Đồng bộ ngân hàng được đưa ra ngoài phạm vi đại tu. Đã đánh giá mức độ hoàn thành của nó (ở mức prototype).
- Viết thiết kế đích (ARCHITECTURE 2.2, 3.2), spec cho 4 tính năng và roadmap M1-M4. Tất cả đang chờ duyệt (Q10).
- Tạo hệ thống ghi bug `docs/bugs/`, quy trình `.claude/rules/bug-hunt.md`, và luật commit trong `CLAUDE.md`.
- Tạo nhánh `overhaul`.

## 2026-11-14: Tái cấu trúc hệ thống tài liệu (chuẩn bị đại tu)
- Gộp 6 tài liệu cũ thành hệ thống mới (xem `docs/README.md`). Bản gốc chuyển vào `docs/archive/`.
- Tạo bộ quy tắc làm việc cho agent: `CLAUDE.md`, `.claude/rules/`, `.claude/agents/reviewer.md`.
- Đọc lại code và ghi các rủi ro tìm thấy vào `BACKLOG.md` và `OPEN-QUESTIONS.md`.

## Đang làm dở (chưa commit lúc 2026-11-14)
- Đồng bộ thông báo ngân hàng: edge function `notify`, bảng `raw_notifications` và `parser_templates`,
  màn `/unparsed` và `/templates`. Xem `product/features/bank-notification-sync.md`.

## v1.1 / v1.0.1: sau vòng test 4
- Cho phép sửa trực tiếp số dư ví.
- Bỏ hẳn nút "Manage" ở Dashboard. Bấm vào thẻ ví là mở form sửa.
- Thêm cột "số dư sau giao dịch" trong lịch sử (`migration_phase7_balance_history.sql`).
- Ghi nhận nhưng chưa sửa: Dashboard và Analytics cập nhật trễ sau khi tạo giao dịch.

## Vòng test 3: "final feedback phase before production"
- Lỗi đổi tab trình duyệt bị reset về Dashboard: sửa trong `AuthProvider` (không chuyển trang khi refresh token).
- Bấm thẻ ví ở Dashboard thì mở form sửa ví (bottom sheet/modal). **Thay thế** yêu cầu cũ "bấm ví thì sang Transactions đã lọc theo ví".
- Bộ lọc đối tác nợ chỉ hiện khi đang lọc theo loại giao dịch nợ.
- Chuyển form sang Zod + react-hook-form + `@hookform/resolvers/zod`, bỏ validate mặc định của HTML.
- Có màn quản lý danh mục riêng, với AI gợi ý icon (prompt tối giản).
- Lịch sử chat AI: chọn ngày/tuần/tháng/năm trên lịch. **Thay thế** yêu cầu "nhóm cố định Today / This Week / This Month" của vòng 2.

## Vòng test 2: Giai đoạn 7, "phase 2 bugs and changes"
- Sửa lỗi `PGRST201`: transactions có 2 khóa ngoại tới wallets, nên phải chỉ rõ `wallets!transactions_wallet_id_fkey`.
- Thay `console.error` và `alert` bằng toast ở luồng AI và luồng Debt.
- Sửa lỗi chữ trùng màu nền ở bộ lọc Analytics. Thay input chọn mặc định của HTML bằng Select tùy biến.
- Ví: chặn âm cho ví thường; thêm cờ thẻ tín dụng (được âm), ví ẩn, che số dư (`is_balance_masked`), chọn màu và icon ví.
- Phân trang và bộ lọc nâng cao cho Transactions và Debt Ledger.
- AI nhận diện TRANSFER (`to_wallet`) và bóc tách `due_date`. Thêm ô ngày hẹn trả trong form tay.
- Biểu đồ donut chuyển được giữa Thu và Chi.
- Component nhập tiền tự thêm dấu chấm hàng nghìn (`money-input.tsx`).
- Bỏ màn Account riêng, đưa thông tin tài khoản vào dropdown trên Header.
- Lưu lịch sử chat AI (`chat_messages`), không tự tải khi mở tab.
- Migration: `migration_phase6.sql`.

## Vòng test 1
- Báo lỗi: chữ trùng màu nền ở bộ lọc Analytics; đổi tab trình duyệt bị reset về Dashboard.
- Yêu cầu đầu tiên về thẻ tín dụng, ví ẩn, chọn màu ví, phân trang, bộ lọc, quản lý danh mục, AI gợi ý icon, due date,
  lưu lịch sử chat, Zod, bỏ màn Account. Phần lớn được làm ở vòng 2.

## Giai đoạn 1-5: xây dựng ban đầu
1. **Hạ tầng**: Next.js + TypeScript + Tailwind + shadcn/ui; tạo project Supabase, 4 bảng lõi, bật RLS; cấu hình biến môi trường.
2. **Giao diện**: layout responsive (bottom nav cho mobile, sidebar cho PC), Light/Dark mode, giao diện 100% tiếng Anh,
   font Plus Jakarta Sans và Lexend; dựng các màn với dữ liệu giả.
3. **Auth và CRUD**: đăng nhập email/mật khẩu, proxy bảo vệ route, tự tạo ví mặc định khi đăng ký, CRUD ví, danh mục, giao dịch;
   trigger cập nhật số dư.
4. **AI**: `/api/chat` với Gemini 2.5 Flash, JSON schema, xoay vòng key, thẻ xác nhận, tự tạo đối tác nợ.
5. **Nợ và báo cáo**: cộng/trừ ví khi vay hoặc cho vay, luồng trả nợ (`repaid_by_transaction_id`), hỏi xác nhận trước khi tạo đối tác mới,
   biểu đồ SVG với dữ liệu thật.

## Giai đoạn 6 (theo kế hoạch cũ): kiểm thử và CI/CD
- Kế hoạch: kiểm thử RLS (user A không thấy dữ liệu user B), đẩy code lên GitHub, nối Vercel, cấu hình redirect của Supabase Auth.
- Trạng thái: Vercel đã chạy. **Chưa có ghi nhận nào về việc kiểm thử RLS.**
