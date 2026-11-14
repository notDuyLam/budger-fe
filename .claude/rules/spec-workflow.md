# Quy trình làm việc: Intake → Spec → Mốc → Báo cáo

## 1. Intake (trước khi viết bất kỳ dòng code nào)
Gom **TOÀN BỘ** vào **MỘT** danh sách duy nhất:
- Các câu hỏi cần người dùng quyết (theo `.claude/rules/decisions-policy.md`).
- Thông tin hoặc quyền truy cập còn thiếu: tài khoản, API key, dữ liệu mẫu (ví dụ nội dung thông báo ngân hàng thật),
  quyền vào Supabase/Vercel…

Mỗi câu kèm sẵn đề xuất của agent để người dùng chỉ cần trả lời "ok".
Câu hỏi đã có trong `docs/OPEN-QUESTIONS.md` thì đưa luôn vào danh sách này.

## 2. Spec cho từng tính năng
Lưu tại `docs/product/features/<tên-tính-năng>.md`, mục "Spec". Mỗi spec gồm đủ 4 phần:
1. **Input**: người dùng hoặc hệ thống đưa vào gì (ví dụ câu chat, thông báo ngân hàng, form).
2. **Output**: kết quả mong đợi (giao dịch nào được tạo, số dư nào đổi, hiển thị gì).
3. **Ràng buộc**: quy tắc bắt buộc (số dư ví thường không âm, số tiền phải khớp, thời gian phản hồi…).
4. **Điều không được làm**: hành vi bị cấm (ví dụ tự lưu giao dịch khi chưa xác nhận, tự đoán số tiền).

Chỗ nào chưa rõ thì ghi sẵn đề xuất, không hỏi mở.

## 3. Chia mốc
- Mỗi mốc phải **chạy được** (app vẫn dùng được sau mốc đó).
- Mỗi mốc có **tiêu chí hoàn thành đo được**.
  Ví dụ: "10/10 câu mẫu trong bộ test AI ra đúng số tiền và đúng loại giao dịch".
- Ghi danh sách mốc vào `docs/history/roadmap.md`.

## 4. Cổng duyệt
Chưa được người dùng duyệt **spec** và **kiến trúc** thì **chưa code**.

## 5. Cuối mỗi mốc
1. Chạy toàn bộ test, lint và build.
2. Gọi agent `reviewer` (`.claude/agents/reviewer.md`).
3. Sửa hết các vấn đề mức **cao**. Vấn đề mức trung bình và thấp chưa sửa thì ghi vào `docs/bugs/BUG-LIST.md` (Nguồn: reviewer).
5. **Commit** ngay khi xong mốc (luật ở `CLAUDE.md`).
4. Viết báo cáo mốc, thêm vào `docs/history/changelog.md`, gồm:
   - Đã làm gì (theo ngôn ngữ người dùng, không liệt kê file).
   - Kết quả test (số pass/fail, test nào fail và vì sao).
   - Phát hiện của reviewer và đã xử lý ra sao.
   - Quyết định mới (trỏ tới `docs/DECISIONS.md`).
   - Các câu trong `docs/OPEN-QUESTIONS.md` cần người dùng trả lời.
   - Rủi ro còn lại.
