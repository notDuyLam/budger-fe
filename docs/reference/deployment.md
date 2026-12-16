# Triển khai & môi trường

> Tài liệu tra cứu. Quyết định lớn về triển khai nằm ở `docs/ARCHITECTURE.md` mục 5.

## Biến môi trường
### Next.js (Vercel và `.env.local`)
| Biến | Dùng ở | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client + server | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client | Key công khai, an toàn nhờ RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Chỉ E2E/script (app hiện không dùng; S2 sẽ dùng ở API xử lý lại Unparsed, sau `requireUser`) | **Bỏ qua RLS. Tuyệt đối không lộ ra client** |
| `GEMINI_API_KEY` | `/api/chat`, `/api/suggest-icon` | Có thể chứa nhiều key cách nhau dấu phẩy để xoay vòng khi một key lỗi hoặc hết quota |

### Edge function `notify` (Supabase secrets)
| Biến | Ghi chú |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase tự cung cấp. **Không cần secret nào khác**: khóa đồng bộ của từng tài khoản nằm trong bảng `sync_keys` (Q27) |

## Môi trường test local (từ M1)
- Cần Docker Desktop đang chạy. `npx supabase start` dựng Postgres, Auth, REST tại `http://127.0.0.1:54321` và áp toàn bộ `supabase/migrations/`.
- `npx supabase db reset` xóa DB local rồi dựng lại từ migration và `supabase/seed.sql`.
- `npm test`: Vitest (logic TypeScript). `npm run test:db`: pgTAP (`supabase/tests/`). `npm run test:e2e`: Playwright (`e2e/`).
- E2E tự lấy URL và key của Supabase **local** (`e2e/local-env.ts`), và **từ chối chạy** nếu URL không phải localhost.
  Biến môi trường của E2E thắng `.env.local`, nên E2E không bao giờ chạm production.
- User test của E2E: `e2e@budger.local`, được tạo tự động bởi `e2e/global-setup.ts`.
- Lớp chặn thứ hai: fixture `e2e/fixtures.ts` chặn mọi request từ trình duyệt tới `*.supabase.co`, và làm test fail nếu có request như vậy.

### Cảnh báo khi đã liên kết project production (`supabase link`)
- **Không bao giờ** chạy `npm run test:db -- --linked` hay `npx supabase db reset --linked`. Lệnh đầu chạy test trên production,
  lệnh sau **xóa sạch DB production**. Các lệnh test mặc định luôn chạy local.
- Dump xong (Q9) thì cân nhắc hủy liên kết: `npx supabase unlink`.

### Lần đầu đẩy migration lên production
- Baseline `20260101000000_baseline.sql` là bản dựng lại của schema **đã có sẵn** trên production, nên **không bao giờ được chạy lên production**.
  Trước lần `supabase db push` đầu tiên, phải đánh dấu nó là đã áp:
  `npx supabase migration repair --status applied 20260101000000`
- Kiểm tra `npx supabase migration list --linked` trước khi push. Chỉ các migration mới của đại tu được ở trạng thái chờ áp.
- **Đã làm 2026-12-07**: baseline đã đánh dấu, 4 migration đã chạy. Lần sau chỉ cần `npx supabase db push --db-url "<PRODUCTION_DB_URL>"`
  (chuỗi nằm trong `.env.staging`, không commit), sau khi sao lưu và chạy trên staging trước.

## Chạy app trên máy nối vào staging
`npm run dev:staging` → http://localhost:3001 (bản build vào `.next-staging`, đọc `.env.staging`, tự dừng nếu trùng production). Thư mục riêng để test E2E build không làm hỏng app đang chạy.
Đăng nhập bằng tài khoản gmail của người dùng (`owner-sync@budger.local` đã xóa 2026-12-18).
Lưu ý: lệnh này ghi đè thư mục `.next`; chạy `npm run build` lại trước khi `npm start` bản thường.

## Quy trình triển khai
- **Mã nguồn**: GitHub, nhánh chính `main`.
- **Frontend + API routes**: Vercel nối thẳng với `main`, mỗi lần push sẽ tự build và deploy.
- **Database**: hiện chạy SQL tay trong SQL Editor kết hợp với `supabase/migrations/`.
  Hướng đã đặt ra từ PRD cũ: chuyển hẳn sang Supabase CLI và test migration ở local trước khi push lên production (xem OPEN-QUESTIONS Q7).
- **Edge function**: `npx supabase functions deploy notify --project-ref <ref> --no-verify-jwt --use-api`
  (`--use-api`: đóng gói trên server Supabase, không cần Docker). **Luôn ghi rõ `--project-ref`** vì CLI đang link production.
  Staging: `hqqnqbuwowcnuudhmphg` (đã deploy 2026-12-09, mốc S1). Production: chỉ lúc nghiệm thu (S4).

## Chuyển DB chính sang `budger-staging` (2026-12-18, người dùng duyệt)
- Dữ liệu ở project `budger` cũ là rác; DB chính giờ là `budger-staging`. Không tạo staging mới: test chạy thẳng trên DB chính
  bằng tài khoản `@budger.local`, teardown xóa sau mỗi lần chạy.
- Đã làm: sao lưu toàn bộ (JSON, `E:\Projects\budger\backups\2026-12-18-before-cleanup`, ngoài repo); xóa 1.095 tài khoản test;
  chuyển khóa MacroDroid và 12 thông báo thật từ `owner-sync@budger.local` (tài khoản test, đã xóa) sang tài khoản chính của người dùng.
  MacroDroid không cần đổi địa chỉ hay khóa.
- Còn lại (người dùng làm trên dashboard): biến môi trường Vercel trỏ sang `budger-staging`; Supabase Auth URL Configuration
  của `budger-staging` thêm domain Vercel. Xong thì merge `overhaul` → `main` (không cần chạy migration: DB đã đủ).

## Checklist đưa lên production
- [ ] Cấu hình biến môi trường trên Vercel giống `.env.local` (trừ giá trị dev).
- [ ] Supabase Auth → URL Configuration: đổi Site URL và Redirect URL từ `http://localhost:3000` sang domain thật.
- [ ] (Tùy chọn) Custom domain trên Vercel và bản ghi DNS (CNAME/A).
- [ ] Kiểm thử RLS: user A không xem và không sửa được dữ liệu của user B. _Giai đoạn 6 cũ, chưa ghi nhận là đã làm._
- [ ] Deploy edge function `notify` lên production và đổi địa chỉ trong MacroDroid (`macrodroid-setup.md`).
