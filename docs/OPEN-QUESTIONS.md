# OPEN-QUESTIONS: câu hỏi chưa có đáp án

> Định dạng mỗi mục: **câu hỏi** | **đề xuất của agent** | **mặc định đang tạm dùng** | **phần việc bị ảnh hưởng** | **trạng thái** (chờ / đã trả lời: <đáp án, ngày>).
> Câu đã trả lời được rút gọn và chuyển xuống mục "Đã trả lời" ở cuối file.

---

## Đang chờ

| # | Câu hỏi | Đề xuất | Mặc định tạm dùng | Ảnh hưởng | Trạng thái |
|---|---|---|---|---|---|

---

## Đã trả lời

| # | Câu hỏi (rút gọn) | Đáp án | Ngày | Ghi chú |
|---|---|---|---|---|
| Q1 | Duyệt ARCHITECTURE hiện trạng | Mục 1: ok. Mục 4: cần thêm thông tin về đồng bộ ngân hàng | 2026-11-14 | Thông tin bổ sung ở `product/features/bank-notification-sync.md`. Mục 4 chuyển sang Q10 |
| Q2 | Vá chỗ hở đăng nhập/phân quyền | A: kiểm tra đăng nhập ở mọi API và server action, `user_id` + RLS cho bảng thông báo | 2026-11-14 | Phần riêng của đồng bộ ngân hàng làm cùng tính năng đó (không nằm trong đại tu) |
| Q3 | Sửa số dư ví trực tiếp | A: tạo giao dịch `ADJUSTMENT` | 2026-11-14 | ARCHITECTURE 2.2 |
| Q4 | Logic trả nợ | A: lưu hướng tiền, trỏ thẳng nợ gốc, trả từng phần, atomic | 2026-11-14 | ARCHITECTURE 2.2. Phát sinh Q11 |
| Q5 | Chặn số dư âm | A: DB chặn, riêng đồng bộ ngân hàng vẫn ghi kèm cảnh báo | 2026-11-14 | Phần cảnh báo cho đồng bộ ngân hàng hoãn theo tính năng đó |
| Q6 | Đồng bộ ngân hàng: chọn ví, chống trùng | A: mẫu chỉ định ví, không đoán; chống trùng bằng mã giao dịch hoặc số dư | 2026-11-14 | **Hoãn**: đồng bộ ngân hàng ngoài phạm vi đại tu. Ghi ở `BACKLOG.md` |
| Q7 | Hợp nhất migration | A: dump baseline, mọi thay đổi qua `supabase/migrations/` | 2026-11-14 | Đã so với production, xem Q9 |
| Q8 | Ngôn ngữ giao diện | A: giữ tiếng Anh | 2026-11-14 | |
| Q9 | Quyền truy cập production để dump schema | Người dùng tự `supabase link` | 2026-11-15 | Dump chỉ đọc: schema production khớp baseline (chi tiết ở changelog M1) |
| Q10 | Duyệt ARCHITECTURE 2.2/3.2, spec, roadmap, mục 4 | Ok, trừ ràng buộc "không được trả vượt số còn nợ": **được trả dư** | 2026-11-15 | ARCHITECTURE 2-5 chuyển sang ĐÃ CHỐT |
| Q11 | Trả lớn hơn số còn nợ | A: chia lần lượt vào các khoản cũ nhất trong một lần Lưu | 2026-11-15 | Kết hợp với "được trả dư": phần dư gắn vào khoản cuối |
| Q12 | Code đồng bộ ngân hàng chưa commit | A: cất sang nhánh `bank-sync-wip`, phải ghi tài liệu đầy đủ | 2026-11-15 | Commit `89f251d`. Hướng dẫn: `reference/bank-sync-wip.md` |
| Q13 | Nợ cũ "Paid" nhưng trả chưa đủ hoặc không có lần trả | A: mở lại theo luật mới, liệt kê trước khi chạy | 2026-11-15 | Dữ liệu thật cho thấy phần lớn là khoản trả chưa được liên kết → Q18 |
| Q14 | Chặn số dư âm khi sửa giao dịch cũ | A: chỉ kiểm số dư cuối; giao dịch làm ví tăng tiền luôn được phép | 2026-11-15 | |
| Q15 | Truy vấn dữ liệu production | A, **CHỈ ĐỌC** | 2026-11-15 | Đã chạy 2 truy vấn SELECT, kết quả ở `reference/production-data-check.md` |
| Q16 | Bộ câu mẫu AI chạy bằng key thật | A, nhưng phải tối ưu (tiết kiệm quota) | 2026-11-15 | Cách chạy tiết kiệm: `reference/ai-samples.md` |
| Q17 | Câu chat thật của người dùng | 6 câu | 2026-11-15 | `reference/ai-samples.md`. Phát sinh Q21, Q22 |
| Q18 | Ghép khoản trả nợ cũ với nợ gốc | Không cần: dữ liệu production hiện tại là dữ liệu test, nhiều dòng lỗi. Người dùng sẽ tạo tài khoản mới | 2026-11-15 | Migration chỉ cần **chạy được** trên dữ liệu cũ, không cần đúng nghĩa. Xem ARCHITECTURE 2.2 (cập nhật Q18-Q20) |
| Q19 | 5 tài khoản trên production | Đều là tài khoản test, bỏ qua | 2026-11-15 | Người dùng sẽ reset dữ liệu production sau, **trước mắt để nguyên** |
| Q20 | Dòng Opening balance cho ví cũ | Bỏ qua (tài khoản test) | 2026-11-15 | Không tạo |
| Q21 | "nợ Bảo 30k tiền bánh mì" (người khác trả hộ) | A: AI tạo 2 dòng trên một thẻ, lưu cùng lúc: chi 30k + đi vay 30k | 2026-11-15 | Làm ở M3. Spec: `product/features/ai-assistant.md` |
| Q22 | "ăn tối 200k, được bao 100k bởi Thư" | A: 1 dòng chi 100k, ghi chú "Thư bao 100k" | 2026-11-15 | Spec: `product/features/ai-assistant.md` |
| Q23 | Migration ví sinh lời lên production lúc nào | A: chạy cùng đợt triển khai đại tu, sau nghiệm thu và sao lưu, **trước** khi merge vào `main` | 2026-12-07 | Áp dụng cho cả migration `20261207130000` (BUG-010, BUG-015). Ghi trong checklist triển khai (STATUS) |
| Q24 | Đồng bộ ngân hàng: tự lưu hay chờ xác nhận | A: tự lưu, gắn nhãn "Synced"; không đọc được thì vào Unparsed | 2026-12-08 | |
| Q25 | Trùng với giao dịch người dùng tự ghi | A: cùng ví, cùng loại, cùng số tiền trong ±2 giờ thì không tạo mới, gắn nhãn "đã khớp ngân hàng" cho dòng tự ghi; mỗi dòng chỉ khớp một lần | 2026-12-08 | Có thể chỉnh sau khi có mẫu thật |
| Q26 | Edge function ghi giao dịch thế nào | A: hàm DB riêng `save_synced_transaction(user_id, …)`, chỉ service role gọi được, chứa luôn logic khớp trùng Q25 | 2026-12-08 | Thay đổi DB |
| Q28 | Mẫu khớp nhưng chưa gắn ví (hoặc ví đã xóa) | A: không lưu, đưa vào Unparsed với lý do | 2026-12-08 | |
| Q29 | Danh mục của giao dịch đồng bộ | A: mẫu gắn danh mục (tùy chọn), không có thì "Uncategorized" + nhắc trên Dashboard. Không gửi thông báo lên Gemini | 2026-12-08 | |
| Q30 | Chuyển tiền giữa hai ví của mình | A: giai đoạn đầu dùng mẫu "ignore" cho chuyển nội bộ, người dùng tự ghi giao dịch chuyển ví. Tự ghép 2 thông báo để giai đoạn sau | 2026-12-08 | |
| Q31 | Chống trùng khi thông báo không có mã giao dịch/số dư | A: cùng nội dung trong 10 phút là trùng; khoản bị bỏ vẫn xem được để khôi phục | 2026-12-08 | Bổ sung cho Q6 |
| Q27 | Thông báo đồng bộ thuộc tài khoản nào | A: mỗi tài khoản một khóa bí mật riêng, tạo và đổi ở trang cài đặt; bỏ `MY_USER_ID` cố định | 2026-12-08 | Thêm bảng khóa (thay đổi DB) |
| Q32 | Bộ nhận thông báo chạy ở đâu | A: Supabase Edge Function `notify` (deploy được lên staging để thu thông báo thật) | 2026-12-08 | Duyệt qua trang đề xuất có sơ đồ |
| Q33 | Đối soát số dư với ngân hàng | A: chỉ cảnh báo khi lệch, kèm nút để người dùng tự điều chỉnh; không tự sửa | 2026-12-08 | Dùng số dư trong thông báo VCB, dư nợ HSBC |
| Q34 | Parser viết cứng của code cũ | A: bỏ, thay bằng "mẫu có sẵn" (VCB, MoMo, HSBC), người dùng chỉ chọn ví | 2026-12-08 | |
| Q35 | App chuyển tiếp trên điện thoại | A: MacroDroid (Android) | 2026-12-08 | Điện thoại Android |
| Q36 | Thông báo thật nằm trên staging ở S1-S3 | A: đồng ý, xóa sau nghiệm thu | 2026-12-08 | |
| Q37 | "Túi Thần Tài" của MoMo | A: ví riêng "Túi Thần Tài" (ví sinh lời) | 2026-12-08 | |
| Q38 | Thay đổi DB của đồng bộ ngân hàng | A: duyệt danh sách (sync_keys, user_id + RLS, ví/danh mục cho mẫu, bank_matched_at, hàm save_synced_transaction); staging trước, production lúc nghiệm thu | 2026-12-08 | Chi tiết ở spec |
| Q39 | Ghi tay/AI sau khi ngân hàng đã ghi cùng khoản (bị trừ 2 lần) | A: lúc Lưu khoản thu/chi mới, có dòng Synced cùng ví, loại, số tiền ±2 giờ thì hỏi [Cập nhật dòng ngân hàng] / [Vẫn ghi mới] | 2026-12-16 | Kèm yêu cầu thêm: tóm tắt khi vào lại app (Q40, Q41) |
| Q40 | Thẻ tóm tắt "ngân hàng đã ghi N khoản" hiện ở đâu | A: thẻ đầu Dashboard (không chặn màn hình), số đếm trên nút chuông; chọn danh mục tại chỗ, Done thì nhắc một lần nếu còn khoản chưa phân loại | 2026-12-16 | |
| Q41 | Nhớ "đã xem" ở đâu | A: trong DB (`raw_notifications.reviewed_at`), xem ở máy này thì máy khác không hiện lại | 2026-12-16 | Kèm: agent tự chạy pgTAP trên staging (`npm run test:db:staging`) |
| Q43 | Dữ liệu production cũ là rác: dùng DB staging làm DB chính? | Đồng ý; không tạo staging mới, test thẳng trên đó bằng tài khoản test đánh dấu và xóa sau khi test; giữ 2 tài khoản gmail | 2026-12-18 | |
| Q42 | Sửa nốt BUG-037/039/041 và 2 khe "đọc rồi ghi" (cần sửa DB: trigger, hàm `update_transaction_details`, tham số mới cho `adjust_wallet_balance`) | Đồng ý ("sửa hết lỗi và push lên đi"), chỉ trên staging | 2026-12-17 | |
