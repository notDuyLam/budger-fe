# Đồng bộ thông báo ngân hàng

Màn hình: `/unparsed`, `/templates`.
Code: `supabase/functions/notify/`, `supabase/functions/_shared/templates.ts`, `src/lib/templates.ts`,
`src/app/actions/templates.ts`, `src/app/api/unparsed/route.ts`

> Tính năng này chưa từng được mô tả trong tài liệu cũ. Nội dung dưới đây viết lại hoàn toàn từ code
> (phần lớn code đang ở trạng thái chưa commit).

## Hiện trạng (đọc từ code ngày 2026-11-14)

### Luồng
1. Trên điện thoại, một app chuyển tiếp thông báo gửi `POST` tới edge function `notify` với header `x-secret`
   và body `{ app, title?, text }`.
2. Edge function kiểm tra secret (so sánh constant-time), validate độ dài, rồi ghép `title + text`.
3. Tạo **khóa chống trùng** = SHA-256 của `app | nội dung | phút hiện tại`, rồi lưu vào `raw_notifications`.
   Bị trùng khóa thì trả `duplicate` và dừng.
4. Áp các **mẫu bóc tách** (`parser_templates`) đang bật, xét theo `priority` giảm dần. Mẫu dùng được khi tên app chứa `template.app`.
   Mẫu đầu tiên khớp sẽ được dùng.
   - Mẫu viết bằng placeholder `{amount}`, `{merchant}`, `{any}`. Loại mẫu: `expense`, `income`, `ignore`.
   - Mẫu `ignore`: đánh dấu là đã xử lý, không tạo giao dịch (dùng cho thông báo quảng cáo, OTP…).
5. Không có mẫu nào khớp thì thử các **parser viết cứng** (`parsers.ts`, kiểu "TK … -50,000 VND tai …").
   Code tự ghi chú là "cần mẫu thật".
6. Vẫn không khớp thì ghi `parse_error = 'no match'`, và thông báo hiện ở màn `/unparsed`.
7. Khớp thì tạo giao dịch `INCOME` hoặc `EXPENSE`, `source = 'notification'`, cho user cố định `MY_USER_ID`.
   **Ví được chọn bằng cách so tên app với tên ví. Không khớp thì lấy ví đầu tiên.**

### Màn Unparsed và Templates
- `/unparsed`: liệt kê các thông báo chưa đọc được. Người dùng tạo mẫu mới ngay từ một thông báo.
- `/templates`: quản lý mẫu (thêm, sửa, bật/tắt, độ ưu tiên).
- Lưu mẫu mới sẽ **parse lại** các thông báo cũ chưa đọc được nếu khớp mẫu đó, và tạo giao dịch tương ứng.

### Test
Có test Deno cho phần bóc tách: `parsers_test.ts`, `templates_test.ts`.

## Mức độ hoàn thành (đánh giá ngày 2026-11-14)

> **Phạm vi:** tính năng này **ngoài phạm vi đợt đại tu** (người dùng quyết ngày 2026-11-14). Không sửa code của nó cho tới
> khi có giai đoạn riêng. Các hướng đã duyệt cho nó (Q2 phần bảng thông báo, Q5 phần cảnh báo, Q6) chờ tới lúc đó.

| Thành phần | Tình trạng | Ghi chú |
|---|---|---|
| Code nằm ở đâu | **Chưa commit** | Toàn bộ là file chưa track hoặc đang sửa trong working tree. Vercel chưa deploy phần frontend của nó (Vercel chỉ deploy những gì đã commit lên `main`) |
| Edge function `notify` | Code xong khung: xác thực, lưu thô, chống trùng, áp mẫu, tạo giao dịch | **Chưa deploy** (xác nhận 2026-11-15: production không có edge function nào). Máy này chưa cài Deno nên chưa chạy được test |
| Bảng DB (3 migration) | Có file migration | **Chưa chạy trên production** (xác nhận 2026-11-15 bằng dump schema: production không có 2 bảng này) |
| Parser viết cứng | Mới là mẫu giả | Có hàm cho Vietcombank, Techcombank và một parser chung, nhưng code tự ghi chú "Placeholder, needs real samples". Chưa có mẫu thông báo thật nào |
| Mẫu do người dùng tạo (`parser_templates`) | Chạy được ở mức logic, có test | Đây mới là cơ chế chính. Parser cứng chỉ là phương án dự phòng |
| Màn `/unparsed`, `/templates` | Có giao diện, gọi được server action | Chưa có trong BottomNav trên mobile, chỉ có trong Sidebar trên PC (thay đổi chưa commit) |
| Huy hiệu "Synced" ở lịch sử giao dịch | Có (thay đổi chưa commit) | |
| App chuyển tiếp trên điện thoại | **Chưa có thông tin** | Không có cấu hình hay tài liệu nào trong repo |
| Chọn ví | Đoán theo tên, không khớp thì lấy ví đầu tiên | Hướng đã duyệt Q6 = A: mẫu chỉ định ví |
| Bảo mật | **Chưa an toàn** | Server action `saveTemplateAndReparse` nhận `userId` từ client và chạy bằng service role. Thiếu `userId` thì lấy user của **một ví bất kỳ** trong DB. `/api/unparsed` không kiểm tra đăng nhập. Hai bảng không có `user_id` |

**Kết luận:** tính năng mới ở mức **bản thử nghiệm (prototype)**. Logic bóc tách đã có, nhưng chưa có dữ liệu thật, chưa an
toàn và chưa rõ đã deploy tới đâu. Vì vậy mình đề xuất **chưa chốt luồng 3** trong ARCHITECTURE mục 4.

## Spec
_Hoãn tới giai đoạn làm tính năng đồng bộ ngân hàng. Phụ thuộc Q2 (phần bảng thông báo), Q5 (phần cảnh báo), Q6._

## Vấn đề đã biết
- Không xác định được ví thì **rơi vào ví đầu tiên**, có thể ghi nhầm ví mà không ai biết. Xem Q6.
- Chống trùng theo phút: 2 giao dịch giống hệt nhau trong cùng một phút sẽ mất một, còn một thông báo bị gửi lặp vắt qua ranh giới phút thì bị ghi 2 lần. Xem Q6.
- Không kiểm tra số dư âm. Xem Q5.
- `/api/unparsed` và các server action dùng service role, không kiểm tra đăng nhập. `raw_notifications` và `parser_templates`
  không có `user_id`, và RLS cho mọi user đọc toàn bộ. Xem Q2.
- Chưa có mô tả về app chuyển tiếp thông báo trên điện thoại (tên app, cấu hình). Cần anh bổ sung.
