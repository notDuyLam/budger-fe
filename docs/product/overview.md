# Tổng quan sản phẩm

## Vấn đề cần giải quyết
Quản lý **toàn bộ tiền của một cá nhân**: tiền ở đâu (các ví), tiêu vào gì (thu chi), ai nợ mình, mình nợ ai,
tháng này tiêu bao nhiêu. AI lo phần ghi chép, để việc ghi chép **nhanh hơn tự gõ form**.

## Người dùng
- Hiện tại: chỉ chủ dự án.
- Hệ thống có nhiều tài khoản (mỗi tài khoản một bộ dữ liệu riêng). Mọi bảng dữ liệu người dùng đều có `user_id`.
- Thiết bị: **cả điện thoại và máy tính**. Ưu tiên mobile (mobile-first), trên PC có sidebar.

## Mức rủi ro
- Không có thanh toán thật. App chỉ ghi chép giao dịch, nợ và số dư.
- Dữ liệu nhạy cảm: số dư, lịch sử chi tiêu, tên người nợ, nội dung thông báo ngân hàng.
- App lỗi thì mất khoảng một buổi chiều để sửa, không ảnh hưởng người khác.

## Những điều KHÔNG muốn (ưu tiên cao nhất khi ra quyết định)
1. **App ghi sai số tiền**: AI hiểu sai, đồng bộ ngân hàng sai, số dư ví lệch, ghi trùng hoặc bỏ sót.
2. **Ghi chép trở nên mất thời gian**: phải qua nhiều bước, nhiều xác nhận thừa, phải sửa lại thông tin AI đoán sai.

Khi hai mục này xung đột thì ưu tiên **đúng số tiền**, nhưng phải giữ số bước thao tác ít nhất có thể.

## Tình huống sử dụng tiêu biểu
1. **Ghi chi tiêu bằng AI**: vừa thanh toán xong, mở app, gõ "tôi vừa mua bánh mì mất 20K". App hiện thẻ xác nhận
   (Chi 20.000đ, ví…, danh mục Ăn uống), bấm Lưu là xong.
2. **Ghi nợ bằng AI**: gõ "Nợ bạn A 100k". App nhận ra đây là đi vay, đối tác là A (chưa có thì hỏi có tạo mới không),
   rồi lưu thành khoản nợ chưa trả.
3. **Đồng bộ tự động**: ngân hàng hoặc ví điện tử gửi thông báo trên điện thoại, app chuyển tiếp lên Budger, giao dịch
   tự xuất hiện mà không cần mở app. Thông báo không đọc được thì nằm ở màn "Unparsed" để xử lý sau.
4. **Xem tình hình**: mở Dashboard xem tổng tài sản và các ví, sang Analytics xem cơ cấu chi tiêu tháng này.

## Danh sách tính năng
| Tính năng | File |
|---|---|
| Dashboard & Ví | `features/dashboard-wallets.md` |
| Giao dịch (ghi tay, lịch sử, bộ lọc) | `features/transactions.md` |
| Trợ lý AI ghi giao dịch | `features/ai-assistant.md` |
| Quản lý nợ | `features/debts.md` |
| Danh mục | `features/categories.md` |
| Báo cáo | `features/analytics.md` |
| Đồng bộ thông báo ngân hàng | `features/bank-notification-sync.md` |
| Đăng nhập & tài khoản | `features/auth-account.md` |
