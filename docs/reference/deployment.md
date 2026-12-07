# Triển khai & môi trường

> Tài liệu tra cứu. Quyết định lớn về triển khai nằm ở `docs/ARCHITECTURE.md` mục 5.

## Biến môi trường
### Next.js (Vercel và `.env.local`)
| Biến | Dùng ở | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client + server | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client | Key công khai, an toàn nhờ RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server (`/api/unparsed`, server actions templates) | **Bỏ qua RLS. Tuyệt đối không lộ ra client** |
| `GEMINI_API_KEY` | `/api/chat`, `/api/suggest-icon` | Có thể chứa nhiều key cách nhau dấu phẩy để xoay vòng khi một key lỗi hoặc hết quota |
| `MY_USER_ID` | Server actions templates | User nhận giao dịch khi parse lại thông báo. **Hiện chưa có trong `.env.local`** |

### Edge function `notify` (Supabase secrets)
| Biến | Ghi chú |
|---|---|
| `MY_SECRET` | Điện thoại phải gửi đúng giá trị này trong header `x-secret` |
| `MY_USER_ID` | User nhận giao dịch đồng bộ |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase tự cung cấp |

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

## Quy trình triển khai
- **Mã nguồn**: GitHub, nhánh chính `main`.
- **Frontend + API routes**: Vercel nối thẳng với `main`, mỗi lần push sẽ tự build và deploy.
- **Database**: hiện chạy SQL tay trong SQL Editor kết hợp với `supabase/migrations/`.
  Hướng đã đặt ra từ PRD cũ: chuyển hẳn sang Supabase CLI và test migration ở local trước khi push lên production (xem OPEN-QUESTIONS Q7).
- **Edge function**: `npx supabase functions deploy notify`. Secret đặt bằng `npx supabase secrets set`.

## Checklist đưa lên production
- [ ] Cấu hình biến môi trường trên Vercel giống `.env.local` (trừ giá trị dev).
- [ ] Supabase Auth → URL Configuration: đổi Site URL và Redirect URL từ `http://localhost:3000` sang domain thật.
- [ ] (Tùy chọn) Custom domain trên Vercel và bản ghi DNS (CNAME/A).
- [ ] Kiểm thử RLS: user A không xem và không sửa được dữ liệu của user B. _Giai đoạn 6 cũ, chưa ghi nhận là đã làm._
- [ ] Đặt secret cho edge function `notify` và cấu hình app chuyển tiếp thông báo trên điện thoại.
