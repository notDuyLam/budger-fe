# Giao dịch (ghi tay, lịch sử, bộ lọc)

Màn hình: `/transactions`, tab **History**. Code: `src/app/(main)/transactions/page.tsx` (khoảng 2.170 dòng, gộp chung với tab AI).

## Hiện trạng (cập nhật sau M3, ngày 2026-11-16)

### Các loại giao dịch và ảnh hưởng tới số dư
| Loại | Ý nghĩa | Ví nguồn | Ví đích |
|---|---|---|---|
| `INCOME` | Thu | + số tiền | |
| `EXPENSE` | Chi (kể cả chi bằng thẻ tín dụng) | − số tiền | |
| `TRANSFER` | Chuyển giữa 2 ví của mình (kể cả trả thẻ tín dụng) | − số tiền | + số tiền |
| `DEBT_LENT` | Cho người khác vay | − số tiền | |
| `DEBT_BORROWED` | Mình đi vay | + số tiền | |
| `DEBT_REPAYMENT` | Trả nợ (mình trả hoặc người ta trả mình) | ± theo cột `direction` lưu sẵn, lấy từ khoản nợ gốc (xem `debts.md`) | |
| `ADJUSTMENT` | Điều chỉnh số dư ví (tạo từ form sửa ví, không tạo từ form giao dịch) | ± theo `direction` | |

- `amount` luôn là số dương. Dấu cộng/trừ do loại giao dịch quyết định.
- Số dư ví do **trigger DB** cập nhật khi thêm, sửa, xóa. Mỗi giao dịch lưu thêm "số dư ví sau giao dịch" để hiện trong lịch sử.
- `status`: `PENDING` (nợ chưa trả hết) hoặc `COMPLETED`. Do trigger DB tính, client gửi lên cũng bị bỏ qua.
- `source`: `manual` (ghi tay hoặc qua AI) hay `notification` (đồng bộ ngân hàng).

### Ghi tay
- Nút "+ Add Transaction" mở form gồm: Mô tả (bắt buộc), Số tiền (bắt buộc, tự thêm dấu chấm hàng nghìn),
  Loại (bắt buộc), Ví (bắt buộc, chỉ ví không ẩn), Ví đích (khi TRANSFER), Danh mục (bắt buộc với thu/chi),
  Đối tác nợ (với các loại nợ), Ngày hẹn trả (chỉ với cho vay/đi vay, không bắt buộc), Ghi chú (không bắt buộc).
- Bấm vào một giao dịch trong lịch sử sẽ mở lại form với dữ liệu cũ để sửa hoặc xóa.
- Validate bằng Zod + react-hook-form.
- Lưu và xóa đi qua hàm DB `save_transaction` / `delete_transaction` (gọi từ `src/lib/money.ts`), **không** ghi thẳng vào bảng.
  Client không tự kiểm số dư nữa: DB chặn ví thường bị âm (chỉ khi thao tác làm giảm ví, Q14) và lỗi hiện bằng toast tiếng Anh dễ hiểu.
- Loại Trả nợ: có ô **Debt to repay** (mặc định khoản cũ nhất còn nợ của đối tác) và dòng xem trước cách chia tiền vào các khoản.
- Chọn "+ Add New Partner" rồi gõ tên thì đối tác được tạo cùng lúc với giao dịch, không hỏi lại.
- Bấm vào dòng Adjustment trong lịch sử chỉ cho xóa; muốn sửa số dư thì sửa ở thẻ ví.

### Lịch sử và bộ lọc
- Có phân trang.
- Bộ lọc: ví, loại giao dịch, danh mục, khoảng ngày, đối tác nợ.
- Bộ lọc **đối tác nợ chỉ hiện** khi loại giao dịch đang chọn là DEBT_LENT, DEBT_BORROWED hoặc DEBT_REPAYMENT.
- Có cột số dư sau giao dịch. Dấu +/− của mỗi dòng tính giống hệt hàm DB `tx_effect`.
- Bộ lọc loại giao dịch có thêm **Adjustment**; dòng điều chỉnh có nhãn và icon riêng.

## Spec: đại tu logic tiền (ĐÃ DUYỆT 2026-11-15)
Dựa trên ARCHITECTURE 2.2 (Q3, Q4, Q5 = A).

**Input**
- Từ form tay hoặc thẻ xác nhận của AI: loại, số tiền, ví, ví đích (TRANSFER), danh mục, đối tác (id có sẵn hoặc tên mới),
  khoản nợ được trả (DEBT_REPAYMENT), ngày hẹn trả, mô tả, ghi chú.
- Sửa: id giao dịch + các trường mới. Xóa: id giao dịch.

**Output**
- Gọi một hàm DB (`save_transaction` / `delete_transaction`). Kết quả chỉ có thể là một trong hai:
  - **Thành công:** giao dịch được ghi, đối tác mới được tạo nếu cần, số dư ví đổi **đúng theo bảng dưới**, "số dư sau giao dịch" được cập nhật.
  - **Thất bại:** **không có gì thay đổi**, giao diện hiện toast với lý do dễ hiểu
    (ví dụ "Ví Tiền mặt không đủ số dư: còn 50.000đ").
- Bảng ảnh hưởng lên số dư (chỉ phụ thuộc vào chính dòng giao dịch đó):

| Loại | Ví nguồn | Ví đích |
|---|---|---|
| INCOME, DEBT_BORROWED | + amount | |
| EXPENSE, DEBT_LENT | − amount | |
| TRANSFER | − amount | + amount |
| DEBT_REPAYMENT, ADJUSTMENT | `direction` × amount | |

**Ràng buộc**
- `amount > 0`. Giao diện chỉ nhận số nguyên VND.
- Ví thường không được âm sau giao dịch, kể cả khi **sửa** một giao dịch cũ. Thẻ tín dụng thì được âm.
  Giao dịch `source = notification` được miễn kiểm tra này.
- TRANSFER: ví đích khác ví nguồn; cả hai ví đều thuộc người dùng.
- Sửa giao dịch thì gỡ toàn bộ ảnh hưởng cũ rồi áp ảnh hưởng mới, trong cùng một transaction.
- Hai thao tác đồng thời trên cùng một ví không được làm lệch số dư (dựa vào khóa dòng của Postgres).
- Báo cáo thu chi chỉ tính INCOME và EXPENSE. `ADJUSTMENT` không bao giờ được tính.

**Điều không được làm**
- Client ghi thẳng vào `wallets.balance`, hoặc ghi nhiều bước rời rạc cho một thao tác.
- Đoán hướng tiền của một giao dịch dựa vào các dòng khác.
- Lưu giao dịch từ AI khi người dùng chưa bấm Lưu.
- Đổi số dư của bất kỳ ví nào khi chuyển dữ liệu cũ sang cấu trúc mới.

**Tiêu chí kiểm (pgTAP)**
T1 thu, chi, chuyển ví đúng số dư · T2 sửa số tiền hoặc đổi ví của giao dịch cũ · T3 xóa giao dịch hoàn đúng số dư ·
T4 ví thường âm thì bị từ chối và không có gì thay đổi · T5 thẻ tín dụng âm được · T6 sửa giao dịch cũ làm ví âm thì bị từ chối ·
T7 `source = notification` được phép âm · T8 tạo đối tác mới và giao dịch thành công cả hai, hoặc thất bại cả hai ·
T9 "số dư sau giao dịch" khớp số dư thật sau mọi thao tác trên · T10 client UPDATE `wallets.balance` bị từ chối.

## Spec: hỏi lại giao dịch lớn (ĐÃ DUYỆT 2026-12-07)
1. **Input**: lưu một giao dịch từ form tay hoặc từ thẻ AI.
2. **Output**: số tiền **trên 5.000.000đ** thì hiện hộp "Large transaction": số tiền viết to, câu hỏi theo loại
   ("Did you really spend this amount from "Credit Card"?") và lời nhắc kiểm số 0. "Yes, it's real" thì lưu; "No, go back" thì không lưu,
   form vẫn mở để sửa. Với thẻ AI, hộp này hiện trước hộp "tạo đối tác mới".
3. **Ràng buộc**: áp dụng cho Chi, Thu, Cho vay, Đi vay, Trả nợ. Đúng 5.000.000đ thì không hỏi. Sửa giao dịch cũ chỉ hỏi khi số tiền đổi.
   Ngưỡng cố định trong code (`LARGE_TX_THRESHOLD`, `src/lib/money.ts`), chưa có phần cài đặt.
4. **Điều không được làm**: không hỏi với Chuyển ví và Điều chỉnh số dư; không tự lưu khi người dùng chưa bấm "Yes".
- Kiểm: Vitest `needsLargeConfirm`; E2E `e2e/features-1207.spec.ts` (form, chuyển ví, đúng ngưỡng, thẻ AI 100 tỷ).

## Vấn đề đã biết
- ~~Kiểm tra số dư chỉ ở client~~: đã sửa ở M2/M3, DB chặn.
- ~~Thao tác nhiều bước không atomic~~: đã sửa ở M2/M3, mọi lần lưu là một hàm DB.
- Tính lại "số dư sau giao dịch" vẫn quét toàn bộ giao dịch của ví (một câu UPDATE, chỉ ghi dòng đổi), sẽ chậm dần khi dữ liệu rất nhiều.
- Thứ tự lịch sử dựa vào `created_at`, mà ghi tay thì không chọn được ngày giao dịch khác ngày tạo (cần xác nhận lại khi viết spec).
