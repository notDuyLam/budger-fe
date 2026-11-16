# Đăng nhập & tài khoản

Màn hình: `/login`, menu tài khoản trên Header. Code: `src/app/login/page.tsx`, `src/components/shared/AuthProvider.tsx`,
`src/components/shared/Header.tsx`, `src/proxy.ts`

## Hiện trạng (cập nhật sau M4, ngày 2026-11-16)
- Đăng ký và đăng nhập bằng email + mật khẩu (Supabase Auth).
- Đăng ký xong thì trigger DB tự tạo 1 ví mặc định và các danh mục mặc định.
- `AuthProvider` lắng nghe trạng thái đăng nhập và ghi access token vào cookie `sb-access-token` (hạn 7 ngày).
  Chỉ chuyển trang khi thật sự đăng nhập hoặc đăng xuất. Không chuyển trang khi refresh token, để sửa lỗi "đổi tab trình duyệt
  là bị đá về Dashboard".
- `proxy.ts` bảo vệ mọi route trừ `/`, `/login`, `/api/*`, file tĩnh. Token thiếu hoặc hết hạn (đọc `exp` của JWT) thì về `/login?redirect=…`.
  Ở `/login` mà phiên còn làm mới được thì tự quay về trang cũ. Tham số `redirect` chỉ nhận đường dẫn nội bộ.
- `/api/chat`, `/api/suggest-icon` xác thực bằng `getUser(token)`, trả 401 khi thiếu/sai token. Client gửi `Authorization: Bearer` (hàm `authHeaders()`).
- **Không có màn tài khoản riêng.** Thông tin tài khoản và nút đăng xuất nằm trong dropdown trên Header.
- Giao diện có Light/Dark mode, lưu lựa chọn trong `localStorage`. Font: Plus Jakarta Sans và Lexend. Giao diện bằng tiếng Anh.

## Spec: siết đăng nhập (ĐÃ DUYỆT 2026-11-15)
Dựa trên Q2 = A, ARCHITECTURE 3.2. Không gồm phần của đồng bộ ngân hàng (`/api/unparsed`, server action templates, edge function).

**Input**
- Request vào các page trong nhóm `(main)`.
- Request vào `/api/chat` và `/api/suggest-icon`.

**Output**
- Page: không có token hoặc token hết hạn thì chuyển về `/login?redirect=<đường dẫn cũ>`. Đăng nhập lại xong thì quay về đúng trang cũ.
- API: không có token hoặc token không hợp lệ thì trả `401 { error }`. Hợp lệ thì xử lý bình thường.
- Client gửi kèm access token (header `Authorization: Bearer …`) khi gọi API.

**Ràng buộc**
- `proxy.ts` áp cho **mọi** route trừ `/`, `/login`, `/api/*` và file tĩnh (dùng danh sách loại trừ, để route mới thêm vào tự được bảo vệ).
  Proxy chỉ kiểm tra token còn hạn **tại chỗ** (đọc `exp` trong JWT), không gọi mạng, để không làm chậm mỗi lần chuyển trang.
  Dữ liệu vẫn được RLS bảo vệ.
- API route xác thực **đầy đủ** bằng `supabase.auth.getUser(token)`.
- Không đổi luồng đăng nhập, đăng ký và đăng xuất hiện tại. Không tái phát lỗi "đổi tab là bị đá về Dashboard".

**Điều không được làm**
- Tin `userId` do client gửi lên.
- Đưa service role key ra client hoặc vào code chạy trên trình duyệt.
- Sửa code đồng bộ ngân hàng trong đợt này.

**Tiêu chí kiểm**
A1 gọi `/api/chat` không có token thì nhận 401 · A2 token giả hoặc hết hạn thì nhận 401 · A3 vào `/categories` khi chưa đăng nhập thì bị chuyển về `/login`, đăng nhập xong quay lại `/categories` ·
A4 đã đăng nhập thì mọi page và AI chạy như cũ · A5 đổi tab trình duyệt 5 phút rồi quay lại thì vẫn ở trang cũ.

## Vấn đề đã biết
- ~~Proxy chỉ kiểm cookie có tồn tại, bỏ sót route~~: đã sửa ở M4. Phần của đồng bộ ngân hàng (`/api/unparsed`, templates) vẫn hoãn theo tính năng đó.
- Test A1-A5 (`e2e/auth.spec.ts`) đã viết nhưng chưa chạy; đang chờ kiểm thủ công T7-T8.
- Lỗi "đổi tab trình duyệt là bị reset về Dashboard" đã được báo ở cả 3 vòng test. Cần xác nhận lại là đã hết hẳn.
