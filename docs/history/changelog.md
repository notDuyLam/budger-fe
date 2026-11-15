# Changelog: lịch sử phát triển

> Ghi theo thứ tự thời gian, mới nhất ở trên cùng. Báo cáo mốc của đợt đại tu sẽ được thêm vào đây
> (mẫu ở `.claude/rules/spec-workflow.md` mục 5).
> Bản gốc của các tài liệu cũ nằm ở `docs/archive/`.

---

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
