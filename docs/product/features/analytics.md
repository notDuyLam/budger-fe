# Báo cáo

Màn hình: `/analytics`. Code: `src/app/(main)/analytics/page.tsx`

## Hiện trạng (đọc từ code ngày 2026-11-14)
- Chọn khoảng thời gian (tuần, tháng, năm) bằng component Select tùy biến.
- Hiện **tổng thu** và **tổng chi**. Chỉ tính giao dịch `INCOME` và `EXPENSE`. Chuyển ví và nợ không tính.
- **Biểu đồ donut (SVG)**: cơ cấu theo danh mục, có nút chuyển giữa **Chi** và **Thu**. Bấm vào một phần để lọc chi tiết.
- **Biểu đồ cột (SVG)**: so sánh thu/chi theo ngày trong tuần hoặc theo tuần trong tháng.

## Spec
_Chưa có. Viết trong giai đoạn Intake._

## Vấn đề đã biết
- Báo cáo không cập nhật ngay sau khi tạo giao dịch (độ trễ nhẹ, vòng test 4, chưa sửa).
- Chi bằng thẻ tín dụng được tính là chi ngay lúc quẹt (đúng thiết kế). Trả thẻ là TRANSFER nên không bị tính 2 lần.
- Lỗi cũ "chữ trùng màu nền ở bộ lọc" đã được báo ở vòng test 1-2. Cần kiểm lại khi đại tu.
