# Nhật ký các buổi test

> Mỗi buổi test thêm một mục mới lên **đầu** file, theo mẫu dưới đây.

```
## YYYY-MM-DD: <tên buổi, ví dụ "Rà bug cũ" / "Tìm bug mới: Nợ">
- Môi trường: Supabase local + dữ liệu seed | trình duyệt | viewport
- Phạm vi: <tính năng hoặc mục đã test>
- Cách test: <bộ test tự động nào, kịch bản thủ công nào>
- Kết quả: X test pass, Y fail (tên test fail)
- Bug tìm ra: BUG-XXX, BUG-YYY
- Commit: <hash>
```

## 2026-11-16: Kịch bản thủ công cho M3 + M4 (CHỜ NGƯỜI DÙNG CHẠY)
- Môi trường: `npm run dev` (máy anh), tài khoản mới, mobile hoặc PC. Ghi kết quả Đạt/Lỗi vào từng dòng rồi báo lại.
- Lý do: agent không được chạy test cần Docker (DECISIONS 2026-11-16).

| # | Làm gì | Kỳ vọng | Kết quả |
|---|---|---|---|
| T1 | Dashboard: bấm ví "Ví tiền mặt", sửa số dư 0 → 1.000.000, ghi chú "test", Save | Ví 1.000.000; lịch sử có dòng "Adjustment" +1.000.000 | |
| T2 | Ghi chi 200.000, rồi chuyển 300.000 sang một ví khác | Ví tiền mặt 500.000; ví kia +300.000 | |
| T3 | Cho "Lan" (đối tác mới) vay 100.000; rồi Repayment Lan trả 30.000 | Màn Nợ: "còn 70.000 / gốc 100.000", tag Partially paid | |
| T4 | Repayment Lan trả tiếp 70.000 | Khoản của Lan thành Paid; ví tiền mặt 500.000 | |
| T5 | Ghi chi 9.999.999 | Báo "doesn't have enough money", số dư không đổi | |
| T6 | Chat AI: "nợ Bảo 30k tiền bánh mì" → Save → Yes, Create | 2 dòng (chi + đi vay), số dư ví không đổi | |
| T7 | Đăng xuất, gõ thẳng `/categories` | Về `/login`; đăng nhập xong quay lại `/categories` | |
| T8 | Để tab mở hơn 1 giờ (hoặc hôm sau) rồi bấm sang trang khác | Vẫn vào được, không bị bắt đăng nhập lại | |
| T9 | Trong lúc chạy `npm run dev`, mở Task Manager | Số process Node không tăng mãi (lần E2E cuối dev server tự đẻ hàng trăm process và hết RAM) | |

