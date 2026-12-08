# Code đồng bộ ngân hàng đang làm dở (nhánh `bank-sync-wip`)

> **Đã lấy lại 2026-12-09** vào nhánh `bank-sync` (mốc S0): 3 migration gộp thành `20261209100000_bank_sync.sql`, bỏ parser cứng,
> logic mẫu chỉ còn một bản (`supabase/functions/_shared/templates.ts`), test chạy bằng Vitest. File này giữ để tra cứu.
>
> Cất ngày **2026-11-15** theo quyết định Q12 = A. Tính năng này **ngoài phạm vi đại tu**.
> Spec và hiện trạng của tính năng: `docs/product/features/bank-notification-sync.md`. Việc còn nợ: `docs/BACKLOG.md` mục D1-D6.

## 1. Nó nằm ở đâu
| | |
|---|---|
| Nhánh | `bank-sync-wip` (đã push lên GitHub ngày 2026-12-07) |
| Commit | `89f251d` "chore: park unfinished bank notification sync code" |
| Tách ra từ | `overhaul` tại commit `4d42bfb` |
| Trên production | **Chưa có gì**: edge function `notify` chưa deploy, 3 migration chưa chạy (đã kiểm bằng dump schema ở Q9 và truy vấn chỉ đọc ngày 2026-11-15) |

Vì sao cất: (1) 3 migration của tính năng này nằm chung thư mục `supabase/migrations/`, nên mỗi lần dựng DB local chúng cũng
chạy theo, làm DB test khác production; (2) M3 phải sửa `transactions/page.tsx` và `Sidebar.tsx`, đúng 2 file đang có code dở;
(3) lúc triển khai, `supabase db push` sẽ đẩy luôn 3 migration này lên production.

> Nhánh đã có bản sao trên GitHub (`origin/bank-sync-wip`). Push nhánh này **không** làm Vercel deploy (Vercel chỉ deploy `main`).

## 2. Trong nhánh có gì (19 file)
| Nhóm | File | Làm gì |
|---|---|---|
| DB | `supabase/migrations/20261003150910_raw_notifications.sql` | Thêm cột `transactions.source` (IF NOT EXISTS, trùng với migration `20260102000000` của đại tu) và bảng `raw_notifications` (lưu thông báo thô, chống trùng bằng `dedupe_key`) |
| DB | `supabase/migrations/20261004163500_parser_templates.sql` | Bảng `parser_templates` (mẫu bóc tách do người dùng tự định nghĩa) |
| DB | `supabase/migrations/20261004165200_add_ignore_type.sql` | Cho phép mẫu loại `ignore` (bỏ qua thông báo) |
| Edge function | `supabase/functions/notify/index.ts`, `parsers.ts` | Nhận thông báo từ điện thoại (header `x-secret`), bóc tách số tiền, tạo giao dịch `source = notification` bằng service role |
| Edge function | `supabase/functions/_shared/templates.ts` | Bộ máy áp mẫu bóc tách, dùng chung cho edge function và app |
| Edge function | `supabase/functions/deno.json`, `deno.lock` | Cấu hình Deno |
| Test | `supabase/functions/notify/parsers_test.ts`, `_shared/templates_test.ts` | Test Deno cho phần bóc tách (chạy bằng `deno test`, không nằm trong `npm test`) |
| Giao diện | `src/app/(main)/unparsed/page.tsx` | Màn xem các thông báo không bóc tách được |
| Giao diện | `src/app/(main)/templates/page.tsx` | Màn quản lý mẫu bóc tách |
| Server | `src/app/api/unparsed/route.ts`, `src/app/actions/templates.ts` | API và server action, dùng service role |
| Server | `src/lib/supabase-admin.ts`, `src/lib/templates.ts` | Client service role; logic mẫu phía app |
| Sửa file có sẵn | `src/app/(main)/transactions/page.tsx` | Nhãn "Synced" cho giao dịch `source = notification` (+10 dòng) |
| Sửa file có sẵn | `src/components/shared/Sidebar.tsx` | 2 mục menu: Unparsed Alerts, Parser Templates |
| Sửa file có sẵn | `tsconfig.json` | Bỏ `supabase/functions` khỏi type-check của Next (code Deno) |

## 3. Lấy lại khi làm tính năng này
1. Đại tu xong và đã merge vào `main` trước.
2. Tạo nhánh mới từ `main`, rồi `git merge bank-sync-wip` (hoặc `git cherry-pick 89f251d`).
   - Có thể xung đột ở `transactions/page.tsx` và `Sidebar.tsx` vì đại tu sửa 2 file này. Chỉ cần giữ thêm nhãn "Synced" và 2 mục menu.
3. **Đổi tên 3 migration** sang timestamp mới hơn mọi migration của đại tu (ví dụ `2026MMDD...`). Tên hiện tại (`202610...`)
   **sớm hơn** migration của đại tu, nên Supabase CLI sẽ coi là "migration cũ chưa chạy" và báo lỗi thứ tự khi push.
4. Bỏ dòng `ADD COLUMN IF NOT EXISTS source` trong migration đầu tiên (đại tu đã thêm cột này).
5. Việc bắt buộc trước khi đưa lên production (đã duyệt ở Q2, Q5, Q6, xem `BACKLOG.md`):
   - D1: `/api/unparsed` và server action templates phải xác thực đăng nhập, không nhận `userId` từ client.
   - D2: thêm `user_id` + RLS cho `raw_notifications`, `parser_templates` (hiện policy cho **mọi** user đã đăng nhập đọc **mọi** thông báo).
   - D3: mẫu bóc tách chỉ định ví, không lấy ví đầu tiên.
   - D4: chống trùng bằng mã giao dịch hoặc số dư trong thông báo.
   - D5: cảnh báo khi giao dịch đồng bộ làm ví thường âm.
   - Edge function phải gọi hàm DB `save_transaction` của đại tu (với `source = 'notification'`) thay vì insert thẳng.
6. Biến môi trường cần có: `SUPABASE_SERVICE_ROLE_KEY`, `MY_USER_ID` (Next), `MY_SECRET`, `MY_USER_ID` (secret của edge function).
   Xem `docs/reference/deployment.md`.
