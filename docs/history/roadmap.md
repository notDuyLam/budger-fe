# Roadmap: các mốc của đợt đại tu

> **Trạng thái: ĐÃ DUYỆT (2026-11-15).** Mỗi mốc đều chạy được và có tiêu chí hoàn thành đo được.
> Cuối mỗi mốc: chạy test, gọi reviewer, viết báo cáo, **commit** (`CLAUDE.md` mục Git & commit).
> Mọi việc làm trên nhánh `overhaul` và Supabase local. **Không đụng production cho tới bước Triển khai.**
> Phạm vi: Q2 (trừ phần đồng bộ ngân hàng), Q3, Q4, Q5, Q7. **Không gồm** đồng bộ ngân hàng.

| Mốc | Mục tiêu | Tiêu chí hoàn thành (đo được) | Trạng thái |
|---|---|---|---|
| **M0** | Intake và duyệt | Q9, Q10, Q11 có đáp án (hoặc anh chấp nhận mặc định) | Xong |
| **M1** | **Nền móng test và migration** (Q7): Supabase CLI và DB local qua Docker; migration baseline; chuyển các file `.sql` chạy tay vào `supabase/legacy/`; dữ liệu seed; Vitest, pgTAP, Playwright; các lệnh `npm test`, `npm run test:db`, `npm run test:e2e` | `supabase db reset` dựng được DB từ đầu; schema local khớp production (`db diff` rỗng, nếu có Q9); 3 lệnh test chạy được; có pgTAP mô tả hành vi **hiện tại**, trong đó D4 (lỗi sửa lần trả nợ) được đánh dấu là lỗi đã biết | **Xong 2026-11-15** (đã so khớp với production) |
| **M2** | **Logic tiền trong DB** (Q3, Q4, Q5): cột `direction`, `repays_transaction_id`, loại `ADJUSTMENT`; trigger chỉ dựa vào chính dòng giao dịch; chặn số dư âm; các hàm `save_transaction`, `delete_transaction`, `adjust_wallet_balance`; thu hồi quyền ghi `wallets.balance`; migration chuyển dữ liệu cũ | Toàn bộ pgTAP T1-T10 (`transactions.md`), D1-D7, D6b (`debts.md`) và test điều chỉnh (`dashboard-wallets.md`) pass; chạy migration trên bộ seed "dữ liệu kiểu cũ" thì số dư mọi ví **không đổi** | **Xong 2026-11-15** (163 test pgTAP, diễn tập trên bản sao dữ liệu production) |
| **M3** | **Nối giao diện và AI vào logic mới**: form giao dịch, form ví và màn Nợ gọi hàm DB; hiện "còn nợ", "Partially paid", dòng Adjustment; AI trả `repayment_direction`; AI tạo được 2 dòng trên một thẻ cho ca "người khác trả hộ" (Q21); toast cho mọi lỗi từ DB | `npm run build` và `lint` pass; E2E pass các luồng: chi, chuyển ví, cho vay rồi trả 2 lần, điều chỉnh số dư (số dư khớp kỳ vọng ở mọi bước); D8 pass với Gemini mock | **Xong** 2026-11-16 (changelog) |
| **M4** | **Siết đăng nhập** (Q2, phần không liên quan đồng bộ ngân hàng) | A1-A5 (`auth-account.md`) pass | **Code xong** 2026-11-16, chờ kiểm thủ công T7-T9 |

## Sau đại tu (`.claude/rules/bug-hunt.md`)
| Bước | Nội dung | Kết thúc bằng |
|---|---|---|
| **B1** | Kiểm lại bug cũ (`docs/bugs/old-bugs-recheck.md`) | Mọi dòng đều có kết quả; commit |
| **B2** | Tìm bug mới theo checklist | `BUG-LIST.md` cập nhật; báo cáo; commit |
| **B3** | Sửa bug: mức Cao, rồi Trung bình, rồi Thấp | Mỗi bug có test và commit; reviewer chạy xong |

## Triển khai (cổng nghiệm thu, **hỏi trước khi làm**)
1. Dump và sao lưu toàn bộ dữ liệu production.
2. (Bỏ theo Q18-Q20: dữ liệu production là dữ liệu test.) Hỏi anh: reset production trước rồi mới chạy migration, hay chạy migration trên dữ liệu hiện có.
3. Ghi lại số dư từng ví, chạy migration lên production, so lại số dư từng ví: phải **khớp tuyệt đối**.
4. Merge `overhaul` vào `main` để Vercel deploy frontend mới, cùng lúc với migration (DB mới cần frontend mới).
5. Anh dùng thử và nghiệm thu.

## Đồng bộ ngân hàng (duyệt 2026-12-08, Q24-Q38)
Nhánh `bank-sync`. Spec: `product/features/bank-notification-sync.md`. Cuối mỗi mốc: test, reviewer, báo cáo, commit.

| Mốc | Mục tiêu | Tiêu chí hoàn thành (đo được) | Cần người dùng | Trạng thái |
|---|---|---|---|---|
| **S0** | Chuẩn bị: lấy code từ `bank-sync-wip`, gộp 3 migration cũ, bỏ parser cứng, bóc tách test được bằng Vitest | `npm test`, lint, build xanh; app chạy như cũ | | **Xong** 2026-12-09 (55 test, lint 37 lỗi như cũ, build xanh) |
| **S1** | Nhận và lưu thô: `sync_keys` + màn Khóa, `user_id` + RLS, edge function chỉ lưu, Unparsed theo tài khoản, deploy staging, hướng dẫn MacroDroid | Gửi thử thấy trên staging; khóa sai bị từ chối (N2); tài khoản khác không thấy (N7); thu đủ mẫu thật 4 nguồn | Cài MacroDroid, dùng 3-7 ngày | **Code xong, đã lên staging** 2026-12-09; chờ thu mẫu thật |
| **S2** | Mẫu và ghi giao dịch: mẫu gắn ví/danh mục, mẫu có sẵn, `save_synced_transaction`, chống trùng, khớp giao dịch tự ghi, xử lý lại Unparsed, nhãn Synced | N1, N3-N6, N9 pass; sửa BUG-032 đến 036, 038 (reviewer S1) **trước khi bật ghi tiền** | Chạy pgTAP | **Code xong, đã lên staging** 2026-12-15 (E2E 68/68); chờ mẫu thật để chốt mẫu HSBC/MoMo/ZaloPay |
| **S2b** | Q39-Q41: hỏi trùng khi ghi tay sau thông báo; thẻ tóm tắt Dashboard (chọn danh mục tại chỗ, đã xem lưu DB); số đếm nút chuông | E2E Q39, Q40/Q41 pass; pgTAP 010 | | **Code xong trên staging** 2026-12-16 (Vitest 111, E2E 74/74, pgTAP 10/10 file) |
| **S3** | Cảnh báo và đối soát: ví âm, lệch số dư, chưa phân loại | N8 pass | Đọc báo cáo | **Code xong trên staging** 2026-12-16 (E2E 84/84, pgTAP 10/10); sửa BUG-040 |
| **S4** | Triển khai: sao lưu, migration production **trước** khi merge `main`, deploy edge function production, đổi địa chỉ MacroDroid | Dùng 1 tuần không sai tiền, nghiệm thu | Đồng ý trước khi chạm production | |
