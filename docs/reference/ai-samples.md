# Bộ câu mẫu kiểm độ chính xác AI

> Dùng ở bước tìm bug (B1, B2) và mỗi khi sửa prompt. Chạy với **key Gemini thật** (Q16 = A), nên phải tiết kiệm quota.
> Chỉ gửi câu mẫu trong file này cùng tên ví và danh mục giả của dữ liệu seed. Không gửi dữ liệu thật.

## Cách chạy tiết kiệm (Q16: "nên tối ưu hóa")
- Lệnh riêng `npm run test:ai`, **không** nằm trong `npm test`, nên không tự chạy khi test thường.
- **Cache kết quả**: mỗi câu được lưu kết quả theo (phiên bản prompt + câu). Prompt không đổi thì không gọi lại Gemini.
  Chỉ những câu mới hoặc câu có kỳ vọng thay đổi mới tốn lượt gọi. File cache không commit.
- Chạy lần lượt từng câu, dùng 1 key, dừng ngay khi gặp lỗi hết quota (429) thay vì thử hết các key.
- Có thể chạy một phần: `npm run test:ai -- --only "<từ khóa>"`.
- Chấm **chặt** các trường liên quan tiền: loại giao dịch, số tiền, đối tác, chiều trả nợ.
  Chấm **lỏng** danh mục (chấp nhận một tập danh mục hợp lý), vì danh mục dễ sửa trên thẻ xác nhận.
- Dự kiến: khoảng 30 câu, 2-3 lần chạy đầy đủ cho cả giai đoạn tìm bug.

## Câu thật của người dùng (Q17, 2026-11-15)
Không câu nào nói tên ví, nên AI luôn phải chọn ví → liên quan BUG-001 (AI tự chọn ví mà không báo).

| # | Câu | Kỳ vọng | Ghi chú |
|---|---|---|---|
| U1 | đi ăn tối 25k | EXPENSE 25.000, Ăn uống | |
| U2 | nợ Bảo 30k tiền bánh mì | 2 dòng: EXPENSE 30.000 Ăn uống + DEBT_BORROWED 30.000 đối tác Bảo, cùng ví (Q21) | Bảo trả hộ, **không có tiền vào ví**. Cách ghi hiện tại (đi vay → ví +30k) làm ví lệch |
| U3 | đi bhx mất 150k | EXPENSE 150.000, Mua sắm hoặc Ăn uống | "bhx" = Bách Hóa Xanh. Kiểm AI hiểu từ viết tắt |
| U4 | ăn tối 200k, được bao 100k bởi Thư | EXPENSE 100.000 Ăn uống, ghi chú có "Thư bao 100k" (Q22) | Một câu chứa 2 con số. Rủi ro AI ghi 200k |
| U5 | đi grab 95k | EXPENSE 95.000, Di chuyển | |
| U6 | đổ xăng 30k | EXPENSE 30.000, Di chuyển | |

## Câu do agent viết (sẽ bổ sung ở B1)
Nguồn: ví dụ trong spec (`debts.md`, `ai-assistant.md`), bug cũ (`docs/bugs/old-bugs-recheck.md`), checklist tiền trong `.claude/rules/bug-hunt.md`
("20k", "1tr2", "2 triệu rưỡi", số lẻ, số rất lớn, câu không có số tiền).
