# Quản lý nợ

Màn hình: `/debts` (Debt Ledger). Code: `src/app/(main)/debts/page.tsx`, trigger trong `supabase/*.sql`

## Hiện trạng (cập nhật sau M3, ngày 2026-11-16)

### Màn hình
- Đầu trang có 2 số tổng: **Người ta nợ mình** và **Mình nợ người ta**, tính theo **số còn nợ** (gốc trừ đã trả).
- Danh sách nhóm theo đối tác nợ (`debt_partners`).
- Bấm vào một đối tác sẽ mở modal lịch sử nợ và trả của người đó. Mỗi khoản hiện "còn X / gốc Y" và tag
  **Unpaid / Partially paid / Paid** (kèm "overpaid X" nếu trả dư) / **Overdue** (quá `due_date` mà còn nợ).
- Lần trả cũ không gắn với khoản nợ nào (dữ liệu trước đại tu) hiện là "Old repayment (not linked)".
- Hiện cả ví dùng để trả, ví dụ `Tiền mặt → Momo`.
- Có phân trang và bộ lọc giống tab Transactions. Thêm đối tác mới được, và tên bị trùng sẽ báo bằng toast.

### Quy tắc nghiệp vụ
| Hành động | Giao dịch tạo ra | Số dư ví |
|---|---|---|
| Cho vay | `DEBT_LENT`, `PENDING` | − |
| Đi vay | `DEBT_BORROWED`, `PENDING` | + |
| Trả nợ | `DEBT_REPAYMENT` có `repays_transaction_id` trỏ tới khoản nợ gốc. Trả đủ thì khoản gốc thành `COMPLETED` (trigger). Trả một phần được; trả lớn hơn khoản đang chọn thì chia sang các khoản cùng chiều cũ nhất của đối tác, phần dư ghi vào khoản cuối (Q10, Q11) | Nợ gốc là đi vay thì −, là cho vay thì + |
| Xóa giao dịch trả nợ | Khoản nợ gốc tự quay về `PENDING` nếu chưa trả đủ (trigger) | Hoàn lại |
| Xóa / đổi loại khoản nợ đã có lần trả | Bị chặn (`DEBT_HAS_REPAYMENTS`, `DEBT_LOCKED`) | |

- **Khoản nợ gốc được chọn như thế nào:** người dùng chọn ở form (mặc định khoản **cũ nhất** còn nợ); AI chọn khoản cũ nhất theo đúng chiều
  (`repayment_direction`). Cách chia do hàm DB `plan_repayment` quyết định, giao diện chỉ xem trước.
- **Hướng tiền (+/−) của giao dịch trả nợ:** lưu cố định ở cột `direction`, lấy từ khoản nợ gốc lúc ghi. Không bao giờ bị đoán lại.
- Thẻ tín dụng **không** đi qua màn Nợ. Chi bằng thẻ là EXPENSE trên ví thẻ, trả thẻ là TRANSFER.

## Spec: trả nợ từng phần, hướng tiền cố định (ĐÃ DUYỆT 2026-11-15)
Dựa trên Q4 = A, Q11 = A, ARCHITECTURE 2.2 (được trả dư).

**Input**
- Tạo nợ (DEBT_LENT / DEBT_BORROWED): đối tác, số tiền gốc, ví, ngày hẹn trả.
- Trả nợ (DEBT_REPAYMENT): đối tác, số tiền, ví, **khoản nợ được trả**.
  - Từ form: chọn khoản nợ trong danh sách các khoản chưa trả xong của đối tác. Mặc định chọn khoản **cũ nhất**.
  - Từ AI: AI trả thêm trường `repayment_direction` (`THEY_PAY_ME`: "A trả tôi 50k", `I_PAY_THEM`: "tôi trả A 50k").
    App chọn khoản cũ nhất còn nợ theo đúng chiều đó và hiện khoản được chọn trên thẻ xác nhận.

**Output**
- Dòng trả nợ có `repays_transaction_id` = khoản gốc. `direction` lấy từ khoản gốc: cho vay thì +1 (tiền về ví), đi vay thì −1.
- **Còn nợ** = gốc − tổng các lần trả. Khoản nợ chuyển `COMPLETED` khi còn nợ = 0, quay lại `PENDING` khi còn nợ > 0 (sau khi sửa hoặc xóa một lần trả).
- Màn Nợ hiện "còn nợ X / gốc Y" cho từng khoản. Hai số tổng ở đầu trang tính theo **còn nợ**.
- Tag: Unpaid (chưa trả đồng nào), **Partially paid** (mới), Paid, Overdue (quá hạn mà còn nợ).

- **Trả lớn hơn số còn nợ của khoản được chọn (Q11 = A):** app chia lần lượt vào các khoản **cùng chiều** của đối tác,
  từ cũ đến mới, mỗi khoản một dòng trả, tất cả trong **một lần Lưu**. Thẻ xác nhận hiện rõ cách chia.
  Ví dụ: A còn nợ 100k và 50k, A trả 150k thì app ghi 2 dòng: 100k (hết) và 50k (hết).
- **Trả dư:** sau khi đã trả hết mọi khoản cùng chiều mà vẫn còn tiền, phần dư gắn vào khoản cuối cùng. Khoản đó hiện
  "Paid, trả dư X", còn nợ = 0. Ví đổi đúng **toàn bộ** số tiền thực trả.
  Ví dụ: A nợ 100k, A trả 120k thì ví +120k, khoản nợ Paid và hiện "trả dư 20k".

**Ràng buộc**
- Được trả dư. Phần dư không tạo khoản nợ ngược chiều, không tính vào báo cáo thu chi.
- Còn nợ không bao giờ âm: còn nợ = max(0, gốc − tổng đã trả).
- Sửa số tiền gốc xuống thấp hơn tổng đã trả thì bị từ chối.
- Xóa một khoản nợ đã có lần trả thì bị từ chối, báo "hãy xóa các lần trả trước".
- Không đối tác nào có khoản chưa trả theo đúng chiều thì AI hoặc form báo lỗi, không tạo giao dịch trả "mồ côi".
- Mọi thao tác trên đều atomic (`save_transaction` / `delete_transaction`).

**Điều không được làm**
- Đánh dấu cả khoản là đã trả khi mới trả một phần.
- Đoán hướng tiền từ "khoản PENDING mới nhất" như hiện tại.
- ~~Tự động xử lý các khoản trả cũ không liên kết được với nợ nào: phải liệt kê cho người dùng xem trước khi migration.~~
  _Bỏ theo Q18-Q20 (2026-11-15): dữ liệu production là dữ liệu test. Migration giữ đúng chiều cũ của các khoản này, không tự ghép._

**Tiêu chí kiểm (pgTAP + E2E)**
D1 cho vay 100k, nhận trả 30k: ví +30k, còn nợ 70k, trạng thái PENDING · D2 nhận thêm 70k: COMPLETED ·
D3 xóa lần trả 70k: về PENDING, ví −70k · D4 sửa lần trả 30k thành 40k: ví thêm đúng +10k (**test hồi quy cho lỗi hiện tại**) ·
D5 đi vay rồi trả: ví giảm · D6 hai khoản 100k và 50k, trả 150k: 2 dòng trả, cả hai khoản Paid, ví +150k ·
D6b một khoản 100k, trả 120k: Paid, trả dư 20k, ví +120k · D7 xóa khoản nợ đã có lần trả thì bị từ chối ·
D8 AI "A trả tôi 50k" chọn đúng khoản và đúng chiều.

## Vấn đề đã biết
- ~~Trả một phần cũng đánh dấu đã trả~~, ~~hướng tiền bị đoán lại~~, ~~2 lệnh không atomic~~: đã sửa ở M2/M3 (Q4).
- Luật xóa ví / đối tác còn giao dịch chưa chốt: BUG-010.
