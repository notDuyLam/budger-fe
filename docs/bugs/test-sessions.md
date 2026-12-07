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

## 2026-12-07: Sửa bug Trung bình (BUG-001, 008, 009, 010, 015)
- Môi trường: Supabase staging (đã chạy migration `20261207130000`), bản build Next, Chromium 390px và 1440px.
- Kết quả: Vitest **42/42**; E2E **42/42** (thêm 3 test trong `e2e/bugs.spec.ts`, mỗi test chạy 2 viewport). Build pass, lint 37 (không tăng).
- BUG-015 kiểm cả 2 lần lưu gửi **cùng lúc** với cùng mã: chỉ 1 giao dịch, số dư trừ một lần.

## 2026-12-07: Sửa BUG-021 đến 025, 027, 028 và 2 tính năng mới (giao dịch lớn, ví sinh lời)
- Môi trường: Supabase staging (đã chạy migration `20261207120000`), bản build Next, Chromium 390px và 1440px.
- Cách test: `npm test`; `E2E_TARGET=staging npx playwright test` (thêm `e2e/features-1207.spec.ts`, test BUG-021 bỏ `test.fail`).
- Kết quả: Vitest **39/39**; E2E **36/36** (18 mobile + 18 PC). Build pass, lint 37 lỗi (không tăng).
- Ghi chú: test cũ "chi quá số dư" đổi 9.999.999 thành 4.999.999 để không gặp hộp hỏi lại giao dịch lớn (vẫn quá số dư 500.000).

## 2026-12-07: E2E lần đầu trên Supabase staging
- Môi trường: project Supabase staging (schema = 3 migration của `overhaul`), bản build Next (`next build && next start`), Chromium, viewport 390px và 1440px.
- Phạm vi: toàn bộ E2E có sẵn (đăng nhập A1-A5, luồng tiền, AI mock D8/Q21) + test tái hiện BUG-021.
- Cách test: `E2E_TARGET=staging npx playwright test`.
- Kết quả: **24/24 pass** (12 mobile + 12 PC; lần trước chưa chạy lại được sau khi sửa theo reviewer M3). Test BUG-021: lỗi **tái hiện được**
  trên cả 2 viewport (đánh dấu `test.fail`). Sau lượt chạy không còn process node nào sót lại.
- T9 (kịch bản thủ công cũ): **Lỗi**, xác nhận bằng máy. Lượt chạy đầu với `next dev` để lại 845 worker node, 9,4 GB RAM → BUG-026.
- Chưa chạy: pgTAP 007 trên staging (lệnh bị chặn trên máy agent, chờ người dùng quyết).
- Bug tìm ra: BUG-026. Xác nhận BUG-021.

## 2026-12-07: B1, kiểm lại 30 bug và yêu cầu cũ
- Môi trường: không chạy Docker (DECISIONS 2026-11-16). Dùng kết quả pgTAP 163/163 lần cuối (DB không đổi từ đó), Vitest, và đọc code.
- Phạm vi: toàn bộ `old-bugs-recheck.md` (A1-A5, B1-B25). Kết quả từng mục ghi trong file đó.
- Kết quả: 25 mục đạt (A1, B4, B11, B24 chờ anh nhìn tận mắt; B13, B14, B20 đạt phần app, độ hiểu câu của Gemini chờ K6), 5 mục còn lỗi (A2, A5 = BUG-003 đã có, B15, B17, B18).
- Test mới: `supabase/tests/007_rls_other_tables.sql` (RLS cho danh mục, đối tác, lịch sử chat), **chưa chạy**: anh chạy bằng
  `npx supabase test db supabase/tests/007_rls_other_tables.sql` khi tiện.
- Bug tìm ra: BUG-021 (Cao), BUG-022, BUG-023, BUG-024, BUG-025 (Thấp).
- Kịch bản thủ công (CHỜ NGƯỜI DÙNG CHẠY, `npm run dev`, ghi Đạt/Lỗi):

| # | Làm gì | Kỳ vọng | Kết quả |
|---|---|---|---|
| K1 | Analytics: mở bộ lọc thời gian ở cả Light và Dark mode | Chữ đọc rõ ở cả 2 chế độ | |
| K2 | Transactions → thêm giao dịch, chọn ví thứ 2 và một danh mục khác mặc định. Sang tab khác 10 giây rồi quay lại | **Hiện tại sẽ lỗi (BUG-021)**: ví và danh mục nhảy về mặc định. Đừng bấm Lưu | |
| K3 | Tạo một giao dịch rồi bấm sang Dashboard, rồi Analytics | Số mới hiện sau tối đa khoảng 1 giây (BUG-003 chỉ còn là nhịp tải) | |
| K4 | Dashboard: sửa một ví, bật Mask Balance, Save | Thẻ ví và cột số dư trong lịch sử hiện •••••• | |
| K5 | Analytics: chuyển Chi ↔ Thu, bấm một phần của biểu đồ | Danh sách bên dưới chỉ còn danh mục đó | |
| K6 | Chat AI (tốn quota, 3 câu): "cho Huy vay 200k, cuối tuần sau trả"; "chuyển 500k từ momo qua hsbc" (đổi tên ví cho khớp); "mua bánh mì 20k" | Câu 1: ngày hẹn là Chủ nhật tuần sau. Câu 2: loại Transfer, đúng 2 ví. Câu 3: ghi chú để trống | |
| K7 | Mở DevTools, chọn màn 360px, đi qua 5 trang và mở form giao dịch | Không vỡ bố cục, không có thanh cuộn ngang | |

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
| T9 | Trong lúc chạy `npm run dev`, mở Task Manager | Số process Node không tăng mãi (lần E2E cuối dev server tự đẻ hàng trăm process và hết RAM) || Lỗi (agent kiểm 2026-12-07) → BUG-026 |

