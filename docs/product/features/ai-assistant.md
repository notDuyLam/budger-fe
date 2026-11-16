# Trợ lý AI ghi giao dịch

Màn hình: `/transactions`, tab **AI Assistant**. Code: `src/app/(main)/transactions/page.tsx`, `src/app/api/chat/route.ts`

## Hiện trạng (cập nhật sau M3, ngày 2026-11-16)

### Luồng
1. Người dùng gõ câu tự nhiên, ví dụ "Nay đi siêu thị tiêu bằng thẻ tín dụng hết 500k".
2. Client gửi `/api/chat` gồm câu chat + tên các ví (không ẩn) + danh mục + tên đối tác nợ.
3. Server gọi **Gemini 2.5 Flash** với prompt và JSON schema bắt buộc. Có nhiều API key thì key lỗi sẽ chuyển sang key kế tiếp.
   Timeout 12 giây mỗi lần thử.
4. Server kiểm tra lại và chuẩn hóa kết quả (tên ví, danh mục, đối tác phải khớp danh sách), rồi trả về client.
5. Client hiện **thẻ xác nhận** gồm loại, số tiền, ví (và ví đích), danh mục, đối tác, ngày hẹn trả, ghi chú.
   Có 2 nút **Lưu** và **Hủy**.
6. Bấm Lưu thì client gọi hàm DB `save_transaction` (giống ghi tay; ca trả hộ gửi 2 dòng trong một lần lưu). **AI không bao giờ tự ghi vào DB.**
   Thẻ trả nợ hiện khoản được chọn và cách chia trước khi lưu; không có khoản nợ phù hợp thì báo lỗi trên thẻ và khóa nút Save.
   Ca trả hộ (Q21) hiện thêm dòng "Borrowed X from Y (they paid)", có nút × để bỏ.
   Bấm Hủy thì người dùng chat tiếp để sửa.

### Quy tắc bóc tách (trong prompt)
- `amount`: số nguyên dương, đơn vị VND ("20k" thành 20.000, "2 triệu" thành 2.000.000).
- `type`: INCOME, EXPENSE, TRANSFER, DEBT_LENT, DEBT_BORROWED, DEBT_REPAYMENT.
  Ví dụ "cho anh Huy mượn 150k" là DEBT_LENT, "vay Nam 2 triệu" là DEBT_BORROWED, "chuyển 500k từ momo qua hsbc" là TRANSFER.
- `wallet`: phải khớp một ví trong danh sách. **Câu chat không nói ví nào thì AI chọn ví "có khả năng nhất" hoặc ví đầu tiên.**
- `category`: khớp danh sách. Để trống với giao dịch nợ và chuyển ví.
- `partner`: chỉ với giao dịch nợ. Đối tác chưa tồn tại thì app hỏi "Do you want to create a new debt contact…?" trước khi lưu.
- `note`: **chỉ điền khi câu có thêm ngữ cảnh** (ví dụ "ăn trưa với nhóm"). Không có thì để trống, tuyệt đối không tự bịa.
- `due_date`: chỉ với cho vay/đi vay. AI quy đổi cách nói tương đối ("cuối tuần sau") ra ngày YYYY-MM-DD.
- `repayment_direction` (với trả nợ): `THEY_PAY_ME` / `I_PAY_THEM` / null, dùng để chọn đúng chiều khoản nợ (D8).
- `paid_on_behalf` (Q21): "nợ Bảo 30k tiền bánh mì" là EXPENSE có đối tác + cờ này, app lưu thành EXPENSE + DEBT_BORROWED.
- Được bao (Q22): "ăn tối 200k, được bao 100k bởi Thư" là một EXPENSE bằng số tiền mình thật sự trả (100k), ghi chú ai bao.
- Giao dịch nợ mới mặc định `PENDING`.
- Lỗi (số dư âm, trùng đối tác…) hiện bằng **toast**, không dùng `console.error` hay `alert`.

### Lịch sử chat
- Mọi tin nhắn lưu vào bảng `chat_messages`, kèm trạng thái thẻ xác nhận (đã lưu hay đã hủy).
- **Không tự tải toàn bộ lịch sử** khi mở tab. Có khu vực "xem lại chat cũ" với bộ lọc theo **ngày / tuần / tháng / năm**
  (chọn trên lịch) hoặc tất cả. Cách này thay thế yêu cầu cũ "nhóm cố định Today / This Week / This Month".

### Gợi ý icon danh mục
`/api/suggest-icon`: gửi tên danh mục, AI trả về tên một icon. Prompt được thu gọn tối đa để tiết kiệm token.

## Spec
_Chưa có spec riêng (không nằm trong đại tu). Phần AI đổi trong đại tu (trường `repayment_direction`, thẻ xác nhận hiện khoản nợ và cách chia, test D8) đã được duyệt trong spec của `debts.md`. Spec riêng cho AI nên kèm một **bộ câu mẫu** (câu chat → kết quả mong đợi) làm test đo độ chính xác._

### Bổ sung đã duyệt (Q21, Q22, 2026-11-15), làm ở M3
**Input:** câu chat có người khác trả hộ ("nợ Bảo 30k tiền bánh mì"), hoặc được bao một phần ("ăn tối 200k, được bao 100k bởi Thư").

**Output**
- Trả hộ (Q21): một thẻ xác nhận gồm **2 dòng**: EXPENSE 30.000 (danh mục theo món, ví dụ Ăn uống) và DEBT_BORROWED 30.000 với Bảo,
  **cùng một ví**. Bấm Lưu một lần, hai dòng ghi cùng lúc qua một lần gọi hàm DB (thành công cả hai hoặc không dòng nào).
  Kết quả: số dư ví không đổi, nợ Bảo +30.000, chi tiêu Ăn uống +30.000. Sau này "trả Bảo 30k" thì ví −30.000.
- Được bao (Q22): **một dòng** EXPENSE bằng số tiền thật ra khỏi ví (200k − 100k = 100.000), ghi chú "Thư bao 100k". Không tạo nợ.

**Ràng buộc:** thẻ hiện rõ từng dòng và số tiền. Người dùng xóa được một dòng trên thẻ trước khi Lưu.

**Điều không được làm:** ghi DEBT_BORROWED đơn lẻ (làm ví +30k dù không có tiền vào) cho ca trả hộ; ghi 200k cho ca được bao.

**Tiêu chí kiểm:** câu U2 và U4 trong `docs/reference/ai-samples.md`; E2E (Gemini mock) lưu thẻ 2 dòng thì số dư ví không đổi và nợ +30k.

## Vấn đề đã biết
- Không nói ví thì AI **tự chọn ví** mà không có tín hiệu gì cho người dùng biết, nên dễ ghi nhầm ví nếu không để ý thẻ xác nhận.
- `due_date` tính "hôm nay" theo giờ UTC. Chat trước 7h sáng giờ Việt Nam thì ngày quy đổi có thể lệch 1 ngày.
- `/api/chat` không kiểm tra đăng nhập. Xem OPEN-QUESTIONS Q2.
- Mỗi câu chat chỉ tạo **một** giao dịch. Câu "ăn sáng 30k, cà phê 25k" chưa được xử lý thành 2 giao dịch (cần xác nhận khi viết spec).
- Chưa có bộ test đo độ chính xác của AI với key thật (kế hoạch ở `docs/reference/ai-samples.md`, làm ở B1). E2E đã có test với Gemini mock (D8, Q21).
