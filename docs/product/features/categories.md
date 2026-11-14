# Danh mục

Màn hình: `/categories`. Code: `src/app/(main)/categories/page.tsx`, `src/app/api/suggest-icon/route.ts`

## Hiện trạng (đọc từ code ngày 2026-11-14)
- Màn riêng có form thêm/sửa (tên, loại INCOME/EXPENSE, icon) và danh sách danh mục kèm icon.
- Xóa danh mục phải xác nhận qua toast. Giao dịch cũ của danh mục bị xóa sẽ mất danh mục (`category_id` thành NULL).
- **Gợi ý icon bằng AI** dựa trên tên danh mục (xem `ai-assistant.md`).
- Cột `type` vẫn lưu trong DB, nhưng giao diện chọn danh mục khi tạo giao dịch thì **dùng chung**: mọi danh mục chọn được cho cả thu và chi.
- Danh mục mặc định khi đăng ký:
  - Chi: Ăn uống, Di chuyển, Mua sắm, Giải trí, Học tập, Sức khỏe, Tiền nhà, Khác
  - Thu: Lương, Được cho/tặng, Đầu tư, Khác

## Spec
_Chưa có. Viết trong giai đoạn Intake._

## Vấn đề đã biết
- Có 2 danh mục cùng tên "Khác" (một thu, một chi). Khi dùng chung giao diện thì dễ chọn nhầm, và AI cũng khó map.
- `/categories` không nằm trong danh sách route được `proxy.ts` bảo vệ. Xem OPEN-QUESTIONS Q2.
