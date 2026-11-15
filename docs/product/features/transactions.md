# Giao dịch (ghi tay, lịch sử, bộ lọc)

Màn hình: `/transactions`, tab **History**. Code: `src/app/(main)/transactions/page.tsx` (khoảng 2.170 dòng, gộp chung với tab AI).

## Hiện trạng (đọc từ code ngày 2026-11-14)

### Các loại giao dịch và ảnh hưởng tới số dư
| Loại | Ý nghĩa | Ví nguồn | Ví đích |
|---|---|---|---|
| `INCOME` | Thu | + số tiền | |
| `EXPENSE` | Chi (kể cả chi bằng thẻ tín dụng) | − số tiền | |
| `TRANSFER` | Chuyển giữa 2 ví của mình (kể cả trả thẻ tín dụng) | − số tiền | + số tiền |
| `DEBT_LENT` | Cho người khác vay | − số tiền | |
| `DEBT_BORROWED` | Mình đi vay | + số tiền | |
| `DEBT_REPAYMENT` | Trả nợ (mình trả hoặc người ta trả mình) | ± tùy hướng, xem `debts.md` | |

- `amount` luôn là số dương. Dấu cộng/trừ do loại giao dịch quyết định.
- Số dư ví do **trigger DB** cập nhật khi thêm, sửa, xóa. Mỗi giao dịch lưu thêm "số dư ví sau giao dịch" để hiện trong lịch sử.
- `status`: `PENDING` (nợ chưa trả) hoặc `COMPLETED`.
- `source`: `manual` (ghi tay hoặc qua AI) hay `notification` (đồng bộ ngân hàng).

### Ghi tay
- Nút "+ Add Transaction" mở form gồm: Mô tả (bắt buộc), Số tiền (bắt buộc, tự thêm dấu chấm hàng nghìn),
  Loại (bắt buộc), Ví (bắt buộc, chỉ ví không ẩn), Ví đích (khi TRANSFER), Danh mục (bắt buộc với thu/chi),
  Đối tác nợ (với các loại nợ), Ngày hẹn trả (chỉ với cho vay/đi vay, không bắt buộc), Ghi chú (không bắt buộc).
- Bấm vào một giao dịch trong lịch sử sẽ mở lại form với dữ liệu cũ để sửa hoặc xóa.
- Validate bằng Zod + react-hook-form.
- Kiểm tra số dư âm (ví thường) và số dư không đủ khi chuyển ví được làm **ở client** trước khi lưu.

### Lịch sử và bộ lọc
- Có phân trang.
- Bộ lọc: ví, loại giao dịch, danh mục, khoảng ngày, đối tác nợ.
- Bộ lọc **đối tác nợ chỉ hiện** khi loại giao dịch đang chọn là DEBT_LENT, DEBT_BORROWED hoặc DEBT_REPAYMENT.
- Có cột số dư sau giao dịch (commit gần nhất).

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

## Vấn đề đã biết
- Kiểm tra số dư chỉ ở client: hai thao tác đồng thời hoặc đồng bộ ngân hàng có thể vượt qua. Xem OPEN-QUESTIONS Q5.
- Các thao tác nhiều bước (tạo đối tác rồi tạo giao dịch, tạo trả nợ rồi cập nhật nợ gốc) chạy thành nhiều lệnh riêng
  từ client, không atomic. Xem Q4.
- Tính lại "số dư sau giao dịch" duyệt **toàn bộ** giao dịch của ví mỗi lần ghi, nên sẽ chậm dần khi dữ liệu nhiều.
- Thứ tự lịch sử dựa vào `created_at`, mà ghi tay thì không chọn được ngày giao dịch khác ngày tạo (cần xác nhận lại khi viết spec).
