# Kiểm lại bug và yêu cầu cũ

> Làm **sau khi đại tu xong** và **trước khi tìm bug mới** (`.claude/rules/bug-hunt.md`, bước 1).
> Nguồn: 4 vòng test trong `docs/archive/` (V1 = `bug_list_and_changes.md`, V2 = `_2`, V3 = `_3`, V4 = `_4`)
> và kế hoạch cũ (`development_plan.md`, viết tắt DP).
>
> Cột **Kết quả**: `Chưa kiểm` / `Đạt` / `Còn lỗi → BUG-XXX` / `Không còn áp dụng` (ghi lý do).
> Cột **Cách kiểm**: `Tự động` (tên test) hoặc `Thủ công` (mô tả ngắn).

## A. Bug đã báo
| # | Nguồn | Nội dung cần kiểm | Cách kiểm | Kết quả |
|---|---|---|---|---|
| A1 | V1 BUG-01, V2 Bug 3.1 | Đọc code: `Select` dùng màu theo theme (`bg-background`, `text-foreground`); thủ công K1 | Đạt (đọc code), chờ K1 |
| A2 | V1 BUG-02, V2 Bug 2.1, V3 CRITICAL-01 | Đọc code `AuthProvider` + mã nguồn `@supabase/auth-js`; thủ công K2 | Còn lỗi → BUG-021 |
| A3 | V2 Bug 1.1 | Đọc code: mọi chỗ nhúng `wallets` đều chỉ rõ khóa ngoại (`wallets!transactions_wallet_id_fkey`) | Đạt |
| A4 | V2 Bug 3.2 | Đọc code: lỗi DB đi qua `describeMoneyError` → toast; trùng đối tác báo dưới ô nhập. E2E `money-flows` (chặn chi quá số dư) | Đạt |
| A5 | V4 | Đọc code: mỗi trang tự tải khi mở, luôn có nhịp chờ ngắn; thủ công K3 | Còn lỗi → BUG-003 (đã có) |

## B. Yêu cầu cũ: kiểm xem còn chạy đúng không
| # | Nguồn | Nội dung cần kiểm | Cách kiểm | Kết quả |
|---|---|---|---|---|
| B1 | V1 2.1, V2 Logic 1.1 | Tự động: pgTAP 002 (T4, T6, chuyển quá số dư, xóa chuyển ví), E2E `money-flows`. Form và AI đều đi qua `save_transaction` | Đạt |
| B2 | V1 2.1, V2 Logic 1.1 | Tự động: pgTAP 002 T5; đọc code: Net Worth cộng cả số dư thẻ (âm thì trừ, dương thì cộng) | Đạt |
| B3 | V1 2.1, V2 Logic 1.2 | Đọc code: lọc `is_hidden` ở Net Worth, số dư hiện ••••••, form và AI không có ví ẩn | Đạt |
| B4 | V2 Logic 1.2 | Đọc code: công tắc "Mask Balance" trong form sửa ví, số dư hiện •••••• ở Dashboard và lịch sử; thủ công K4 | Đạt (là công tắc trong form, không phải nút trên thẻ) |
| B5 | V1 2.1, V1 2.3 | Đọc code: 4 icon Wallet, CreditCard, Smartphone, PiggyBank; có chọn màu | Đạt |
| B6 | V1 2.2, V2 2.1 | Đọc code: 10 dòng/trang; lọc ngày, loại, ví, danh mục, đối tác; đổi bộ lọc về trang 1 | Đạt |
| B7 | V1 2.2, V2 2.1 | Đọc code: trong cửa sổ đối tác có tìm kiếm, lọc loại, trạng thái, ngày và phân trang | Đạt |
| B8 | V3 II.2 | Đọc code: ô đối tác chỉ hiện với 3 loại nợ; đổi sang loại khác thì bỏ lọc đối tác | Đạt |
| B9 | V3 II.1, V4 | Đọc code: bấm thẻ ví mở bottom sheet (mobile) / modal (PC); không còn nút Manage | Đạt |
| B10 | V4, Q3 | Tự động: pgTAP 004, E2E `money-flows` (điều chỉnh số dư) | Đạt |
| B11 | V1 2.2, V2 4.1 | Đọc code: nút chuyển Chi/Thu, bấm phần biểu đồ lọc danh sách; thủ công K5 | Đạt (đọc code), chờ K5 |
| B12 | V1 2.3, V2 3.4, V3 IV.1 | Đọc code: thêm, sửa, xóa có xác nhận bằng toast; DB cho xóa danh mục đang dùng (review M2 #11) | Đạt, phụ: BUG-022 |
| B13 | V1 2.4, V2 AI 3.3 | Đọc code: ô ngày hẹn chỉ hiện với cho vay/đi vay; Vitest `due_date`. Độ hiểu "cuối tuần sau" cần Gemini thật: K6 | Đạt phần app; ngày tính theo UTC → BUG-002 (đã có) |
| B14 | V2 AI 3.1 | Vitest "chuyển ví: ví đích khác ví nguồn", pgTAP 002 T1. Độ hiểu câu cần Gemini thật: K6 | Đạt phần app |
| B15 | V1 2.5, V3 IV.2 | Đọc code: chỉ tải khi mở lịch sử; lọc ngày, tuần, tháng, năm | Còn lỗi → BUG-023 |
| B16 | V1 2.6, V2 4.3 | Đọc code: không còn trang Account; email và Sign out trong dropdown Header | Đạt |
| B17 | V1 2.6, V3 III.1 | Đọc code: các form dùng Zod; riêng form tạo ví còn `required` | Còn lỗi → BUG-024 |
| B18 | V1 2.6 | Đọc code: còn 2 `<select>` gốc trong form giao dịch | Còn lỗi → BUG-025 |
| B19 | V2 4.2 | Đọc code: mọi ô tiền dùng `MoneyInput`; Vitest "nhận số có dấu chấm hàng nghìn" | Đạt |
| B20 | PRD 5.1.1 | Đọc code: prompt cấm bịa ghi chú; Vitest "ghi chú giả bị bỏ". Độ tuân thủ của Gemini: K6 | Đạt phần app |
| B21 | DP Giai đoạn 5 | Đọc code: hộp "Yes, Create" trước khi tạo đối tác mới; E2E Q21 | Đạt |
| B22 | PRD 5.2 | Tự động: pgTAP 003 D3 (xóa lần trả thì về PENDING, số dư hoàn lại) | Đạt |
| B23 | v1.0.1 | Tự động: pgTAP 002 T9/N1, 003 D4 (sửa lần trả) | Đạt |
| B24 | DP Giai đoạn 2 | Đọc code: theme lưu `localStorage`; Sidebar `md:flex`, BottomNav `md:hidden`. 360px: thủ công K7 | Đạt (đọc code), chờ K7 |
| B25 | DP Giai đoạn 6 | Tự động: pgTAP 001 (wallets, transactions, hàm DB). Mới viết pgTAP 007 cho categories, debt_partners, chat_messages (chưa chạy: cấm Docker) | Đạt cho ví/giao dịch; 007 chờ người dùng chạy |
