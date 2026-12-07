# Dashboard & Ví

Màn hình: `/dashboard`. Code: `src/app/(main)/dashboard/page.tsx`

## Hiện trạng (cập nhật 2026-12-07, sau triển khai production)

### Dashboard
- **Tổng tài sản (Net Worth)** = tổng số dư của các ví **không ẩn**. Ví thẻ tín dụng đang âm thì làm giảm tổng.
- **Danh sách ví**: cuộn ngang trên mobile, lưới 2 cột trên PC.
  Ví ẩn hoặc ví đang che số dư thì hiện `••••••` thay cho số dư.
- **Nút "Show hidden"** cạnh tiêu đề "Accounts & Wallets" (chỉ hiện khi có ví ẩn hoặc ví che số dư): bấm để tạm hiện số dư
  các ví đó, bấm lại ("Hide balances") để che lại. Xem spec bên dưới.
- Ví sinh lời quá 30 ngày chưa cập nhật số dư thì thẻ có nhãn vàng "Update balance" (spec bên dưới).
- **Bấm vào thẻ ví sẽ mở form sửa ví** (bottom sheet trên mobile, modal trên PC). Nút "Manage" đã bỏ (bản v1.1).
- **Giao dịch gần đây**: 5 giao dịch mới nhất, có hiện ghi chú. Dấu +/− tính giống hàm DB `tx_effect`.
- **Tổng thu/chi tháng** chỉ tính INCOME và EXPENSE (không tính cho vay, chuyển ví, điều chỉnh).
- **Nút FAB** góc dưới phải: chuyển nhanh sang AI Assistant.

### Ví
| Thuộc tính | Ý nghĩa |
|---|---|
| Tên, màu, icon | Người dùng chọn. Icon giới hạn trong bộ icon tài chính: ví, thẻ, điện thoại, sổ tiết kiệm |
| `is_credit_card` | Thẻ tín dụng: **được phép âm**, bắt đầu từ 0 và âm dần theo chi tiêu. Trả thẻ là một giao dịch TRANSFER từ ví khác sang. Trả dư thì số dư dương và vẫn tính vào tổng tài sản |
| `is_hidden` | Công tắc **"Hide Wallet"**, công tắc ẩn/hiện **duy nhất** trong form ví. Ví ẩn (sổ tiết kiệm, quỹ riêng, ví không dùng nữa): che số dư `••••••`, không tính vào tổng tài sản, **không xuất hiện khi chọn ví để tạo giao dịch** |
| `is_balance_masked` | Cột cũ (chỉ che số, vẫn tính vào tổng). **Đã bỏ công tắc** "Mask Balance" (2026-12-07); lưu form ví là gỡ cờ này. Cột vẫn giữ trong DB, không cần migration |
| `is_interest_bearing` | Ví sinh lời ("Earns Interest"): bật nhắc cập nhật số dư sau 30 ngày |
| `balance` | Do trigger DB tự cập nhật theo giao dịch. Client **không có quyền** ghi cột này. Sửa số dư trong form ví thì app tạo giao dịch `ADJUSTMENT` (hàm `adjust_wallet_balance`, có ô "Adjustment note") rồi mới lưu tên/cờ |

- Ví thường không được âm: **DB chặn** (`INSUFFICIENT_BALANCE`). Bật/tắt cờ thẻ tín dụng khi ví đang âm bị chặn (`CREDIT_FLAG_NEGATIVE`).
- Tạo ví mới qua hàm `create_wallet` (số dư ban đầu ghi thành một dòng ADJUSTMENT trong cùng transaction).
- Khi đăng ký tài khoản mới, hệ thống tự tạo ví "Ví tiền mặt" (số dư 0).
- **Xóa ví** (BUG-010, trigger `wallet_before_delete`): ví đã có giao dịch (trừ dòng ADJUSTMENT của chính nó) hoặc là ví đích
  của chuyển ví thì **không xóa được**; app báo lỗi và gợi ý bật "Hide Wallet". Ví chỉ có dòng điều chỉnh (tạo nhầm) vẫn xóa được.
  Đối tác nợ đã có giao dịch cũng không xóa được.
- Giao dịch trên 5 triệu (trừ chuyển ví, điều chỉnh) phải xác nhận thêm một lần: xem `transactions.md`.

## Spec: điều chỉnh số dư bằng giao dịch (ĐÃ DUYỆT 2026-11-15)
Dựa trên Q3 = A, ARCHITECTURE 2.2.

**Input**
- Form sửa ví: tên, màu, icon, các cờ (thẻ tín dụng, ẩn ví, ví sinh lời), **số dư mới**, ghi chú điều chỉnh (không bắt buộc).
- Form tạo ví: các trường trên + số dư ban đầu.

**Output**
- Số dư mới khác số dư hiện tại thì gọi `adjust_wallet_balance`, tạo một dòng `ADJUSTMENT` với
  `amount = |chênh lệch|`, `direction = dấu của chênh lệch`, mô tả "Balance adjustment".
  Ví dụ: ví đang 500.000, sửa thành 450.000 thì app ghi ADJUSTMENT, direction −1, amount 50.000.
- Tạo ví có số dư ban đầu khác 0: ví được tạo với số dư 0, kèm một dòng ADJUSTMENT "Initial balance". Cả hai trong cùng một transaction.
- Lịch sử giao dịch hiện dòng điều chỉnh với nhãn riêng ("Adjustment"), có số dư sau giao dịch.
- Các trường khác (tên, màu…) vẫn cập nhật như cũ.

**Ràng buộc**
- Số dư mới của ví thường phải ≥ 0, **trừ khi** số mới lớn hơn số hiện tại (Q14: ví đang âm vẫn được điều chỉnh tăng, ví dụ −700k lên −100k).
- Không cho tắt cờ "thẻ tín dụng" khi ví đang âm. Báo lỗi: "Ví đang âm, hãy đưa số dư về ≥ 0 trước".
- Số dư không đổi thì không tạo dòng điều chỉnh.
- Analytics và tổng thu/chi không tính ADJUSTMENT. Net Worth vẫn bằng tổng số dư như cũ.

**Điều không được làm**
- Ghi thẳng `wallets.balance` từ client.
- Tạo dòng ADJUSTMENT từ AI chat (AI không có loại này).
- Đổi số dư của các ví hiện có khi chạy migration.

**Tiêu chí kiểm**
pgTAP: điều chỉnh tăng, điều chỉnh giảm, điều chỉnh ví thường về số âm bị từ chối, tạo ví kèm số dư ban đầu,
tắt cờ thẻ tín dụng khi âm bị từ chối. E2E: sửa số dư trên giao diện thì thấy dòng Adjustment trong lịch sử.

## Spec: nhắc cập nhật số dư ví sinh lời (ĐÃ DUYỆT 2026-12-07)
1. **Input**: trong form sửa ví, bật công tắc "Earns Interest" (ví dụ ví sinh lời ZaloPay).
2. **Output**: quá **30 ngày** kể từ lần cập nhật số dư gần nhất thì thẻ ví trên Dashboard có nhãn vàng "Update balance".
   Bấm thẻ là mở form sửa ví như thường. Sửa số dư (tạo ADJUSTMENT) thì nhãn biến mất, đếm lại từ đầu.
3. **Ràng buộc**: "lần cập nhật gần nhất" = giao dịch ADJUSTMENT mới nhất của ví, hoặc giao dịch đồng bộ ngân hàng (`source = notification`)
   khi tính năng đó có; chưa có lần nào thì tính từ ngày tạo ví. Cờ lưu ở cột `wallets.is_interest_bearing` (migration `20261207120000`).
   30 ngày cố định trong code (`BALANCE_SYNC_REMINDER_DAYS`).
4. **Điều không được làm**: không dùng popup chặn màn hình; không tự sửa số dư.
- Chưa làm: bật cờ ngay lúc tạo ví (hiện bật trong form sửa ví).
- Kiểm: Vitest `isBalanceSyncDue`; E2E `e2e/features-1207.spec.ts` "Ví sinh lời".

## Spec: nút tạm hiện số dư ví ẩn (ĐÃ LÀM 2026-12-07)
Yêu cầu người dùng sau khi dùng bản production: trước đây muốn xem số dư ví ẩn phải bấm vào từng ví (mở form sửa), bất tiện.
1. **Input**: bấm nút "Show hidden" (icon con mắt) cạnh tiêu đề "Accounts & Wallets" trên Dashboard.
2. **Output**: mọi ví ẩn (`is_hidden`) và ví che số dư (`is_balance_masked`) hiện số dư thật; nút đổi thành "Hide balances".
   Bấm lại thì các ví đó che lại `••••••`.
3. **Ràng buộc**: chỉ đổi cách hiển thị, **không** đổi cờ của ví trong DB. Tổng tài sản không đổi (ví ẩn vẫn không tính).
   Không nhớ trạng thái: tải lại trang hoặc mở lại app thì mặc định che lại. Không có ví ẩn hay ví che số dư thì không hiện nút.
4. **Điều không được làm**: không hiện ví ẩn trong ô chọn ví khi tạo giao dịch; không lưu trạng thái "đang hiện".
- Kiểm: E2E `e2e/features-1207.spec.ts` "Nút 'Show hidden'" (mobile và PC).
- Cùng đợt: bỏ công tắc "Mask Balance" trong form ví vì trùng với "Hide Wallet" và nút ngoài Dashboard (người dùng yêu cầu chỉ giữ một).
  Production lúc đó có 5 ví ẩn, 0 ví che số dư, nên không ví nào đổi trạng thái.

## Vấn đề đã biết
- ~~Sửa số dư trực tiếp không để lại dấu vết~~: đã sửa ở M2/M3, giờ tạo giao dịch ADJUSTMENT (Q3).
- Sau khi tạo giao dịch, Dashboard không cập nhật ngay (có độ trễ nhẹ). Ghi nhận ở vòng test 4, chưa sửa.
- Page dài khoảng 1.100 dòng, gộp cả UI, form và truy vấn. Nên tách ra khi đại tu.
