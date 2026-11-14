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
