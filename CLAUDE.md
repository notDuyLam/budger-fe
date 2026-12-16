# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Budger — hướng dẫn cho agent (đọc đầu tiên mỗi phiên)

> Đọc xong file này thì đọc ngay `.claude/STATUS.md` (đang làm gì, bước tiếp theo). Đổi trạng thái việc nào thì cập nhật file đó trong cùng commit.

## Dự án
Budger là web app quản lý toàn bộ tiền của một cá nhân (ví, thu chi, nợ, báo cáo). AI giúp ghi chép nhanh
bằng câu tự nhiên ("vừa mua bánh mì 20k", "nợ bạn A 100k"), và app tự đồng bộ từ thông báo ngân hàng.
Không có thanh toán thật. Hiện chỉ một người dùng (chủ dự án), nhưng hệ thống hỗ trợ nhiều tài khoản.
Mức rủi ro: **thấp**. Lỗi chỉ tốn khoảng một buổi chiều sửa, không ảnh hưởng người khác.
Hai điều tuyệt đối tránh: **ghi sai số tiền** và **làm việc ghi chép trở nên mất thời gian**.

## Vai trò
- Người dùng: PM + người review. Không đọc từng dòng code, chỉ review ở mức hệ thống (kiến trúc, spec, báo cáo).
- Agent: developer. Tự chịu trách nhiệm chất lượng code, test và tài liệu.
- Viết tài liệu và báo cáo bằng tiếng Việt, ngắn gọn, dễ hiểu với người không đọc code.

## Cách làm việc
- Làm tự chủ càng lâu càng tốt. Chỉ dừng chờ trả lời khi bị chặn hoàn toàn.
- Việc nào phải hỏi, việc nào tự quyết, hỏi thế nào: xem `.claude/rules/decisions-policy.md`.
- Quy trình Intake → spec → mốc → báo cáo: xem `.claude/rules/spec-workflow.md`.
- Tự quyết việc gì thì ghi vào `docs/DECISIONS.md`. Bị chặn thì ghi vào `docs/OPEN-QUESTIONS.md` rồi làm tiếp phần khác.
- Không tự đổi những gì đã chốt trong `docs/ARCHITECTURE.md`.

## Các giai đoạn hiện tại
1. **Đại tu** theo `docs/history/roadmap.md`. **Đồng bộ ngân hàng** đang làm (từ 2026-12-08, mốc S0-S4 trong roadmap).
- **DB chính từ 2026-12-18 là project `budger-staging` (ref `hqqnqbuwowcnuudhmphg`, file `.env.staging`).** Project `budger` cũ bỏ đi (người dùng tự xóa); không khôi phục, không đụng.
  Được test thẳng trên DB chính, nhưng: chỉ dùng tài khoản test đuôi `@budger.local` (E2E tự xóa hết sau mỗi lần chạy, `e2e/global-teardown.ts`);
  **không bao giờ** đọc-ghi dữ liệu của 2 tài khoản thật (gmail) trong test.
2. **Tìm bug**: kiểm lại bug cũ trước (`docs/bugs/old-bugs-recheck.md`), rồi mới tìm bug mới. Quy trình ở `.claude/rules/bug-hunt.md`.
3. **Sửa bug**, rồi tới nghiệm thu.

## Git & commit (bắt buộc)
- Làm trên nhánh `overhaul`. **Không** commit hay merge vào `main` (Vercel tự deploy `main`). Chỉ merge khi nghiệm thu.
  Không push nếu người dùng chưa yêu cầu.
- **Xong một phần lớn là commit ngay.** Ví dụ: xong một mốc đại tu; xong kiểm lại bug cũ; xong ghi bug mới;
  sửa xong một bug hoặc một nhóm bug; cập nhật docs đáng kể.
- Trước khi commit có code: test và build phải pass; lint không được tăng lỗi so với trước (xem DECISIONS). Commit có test đỏ có chủ đích thì ghi rõ trong message.
- Message theo dạng `feat|fix|test|docs|refactor|chore: <mô tả>`.
- Chỉ stage đúng file của phần việc đó, **không** `git add -A`. Không commit `.env*`. Không commit code đang làm dở (test/build chưa xanh).

## Cổng người dùng duyệt
1. **Đầu vào**: duyệt danh sách Intake, kiến trúc và spec. Chưa duyệt thì chưa code.
2. **Cuối mỗi mốc**: đọc báo cáo mốc (đã làm gì, test, phát hiện của reviewer, câu hỏi mở, rủi ro).
3. **Nghiệm thu**: dùng thử và chấp nhận.

## Lệnh cơ bản
- `npm install`; `npm run dev` (http://localhost:3000); `npm run lint`; `npm run build`
- Test: `npm test` (Vitest, `src/**/*.test.ts`). **Cấm chạy test cần Docker** (`test:db`, `test:e2e`, `supabase start`) từ 2026-11-16: làm máy hết RAM. Agent chỉ chạy `npm test`, `npm run lint`, `npm run build`. Cần kiểm DB/giao diện thì viết kịch bản test thủ công và nhờ người dùng chạy.
  (Vẫn giữ và viết thêm file pgTAP `supabase/tests/`, Playwright `e2e/` để người dùng chạy khi muốn.)
  **Được** chạy E2E trên project Supabase staging (không cần Docker, từ 2026-12-07): `E2E_TARGET=staging npx playwright test` (đọc `.env.staging`, tự dừng nếu trùng production; server E2E là bản build, không phải `next dev`).
  **Được** chạy pgTAP trên staging (không cần Docker, từ 2026-12-16): `npm run test:db:staging [file...]` (chỉ chạy file bọc `begin; ... rollback;`, tự dừng nếu không phải staging).
- Chạy một test: `npx vitest run <file> -t "<tên>"` · `npx supabase test db supabase/tests/<file>.sql` · `npx playwright test e2e/<file> --project=mobile`
- **Cấm** `--linked` với `supabase test db` / `db reset` (chạm production).

## Kiến trúc (chi tiết: `docs/ARCHITECTURE.md`)
- Trang trong `src/app/(main)/` là client component, đọc Supabase trực tiếp qua `src/lib/supabase.ts` (anon key + RLS). Không dùng React Query.
- Số dư ví do **trigger DB** tính từ `transactions` (`wallets.balance`, `wallet_balance_after`). Mọi ghi tiền đi qua `src/lib/money.ts`,
  lớp gọi hàm DB `save_transaction` / `delete_transaction` / `adjust_wallet_balance` / `create_wallet` / `plan_repayment` (`supabase.rpc`).
  **Không** insert/update thẳng bảng `transactions` hay cột `wallets.balance` từ page. Chi tiết hàm DB: `docs/reference/database.md`.
- Schema: `supabase/migrations/` (nguồn sự thật), seed: `supabase/seed.sql`. `supabase/legacy/` là SQL cũ, không dùng. `supabase/checks/` là truy vấn chỉ-đọc kiểm production.
- AI: `src/app/api/chat/route.ts` gọi Gemini REST (xoay vòng key); chuẩn hóa kết quả ở `src/lib/ai/normalize-transaction.ts`.
- Đăng nhập: `src/proxy.ts` là middleware của Next 16 (chặn trang). API route gọi `requireUser` (`src/lib/server-auth.ts`, kiểm `Authorization: Bearer`); client gửi header qua `authHeaders`.

## Tài liệu
- Quy tắc: `.claude/rules/` (decisions-policy, spec-workflow, bug-hunt). Reviewer: `.claude/agents/reviewer.md`.
- `docs/README.md` (mục lục) · `docs/DECISIONS.md` · `docs/OPEN-QUESTIONS.md` · `docs/bugs/BUG-LIST.md` · `docs/BACKLOG.md`
