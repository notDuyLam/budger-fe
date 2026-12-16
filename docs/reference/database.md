# Database: chi tiết kỹ thuật

> Tài liệu tra cứu, mô tả **hiện trạng sau M2** (2026-11-15). Quyết định về data model nằm ở `docs/ARCHITECTURE.md` mục 2.
> Mọi thay đổi DB phải hỏi người dùng (`.claude/rules/decisions-policy.md`).

## Nguồn SQL
Mọi thay đổi DB đều qua `supabase/migrations/` (Q7). Các file SQL chạy tay cũ nằm ở `supabase/legacy/`, chỉ để tham khảo.

| Migration | Nội dung |
|---|---|
| `20260101000000_baseline.sql` | Gộp 4 file chạy tay cũ theo đúng thứ tự + cột `is_balance_masked`. Đã so khớp với schema production (Q9). **Không bao giờ chạy lên production** (xem `deployment.md`) |
| `20260102000000_transactions_source.sql` | Cột `transactions.source` (IF NOT EXISTS) |
| `20261115120000_money_logic.sql` | **M2**: logic tiền mới (mục "Trigger và hàm" bên dưới) và chuyển dữ liệu cũ |

Đồng bộ ngân hàng: migration `20261209100000_bank_sync.sql` (nhánh `bank-sync`, đã chạy trên staging 2026-12-09, chưa có trên production). Xem mục cuối file.
Kiểm tra dữ liệu production (chỉ đọc): `supabase/checks/`, kết quả ở `production-data-check.md`.

## Bảng
### `wallets`
`id`, `user_id` → auth.users (cascade), `name`, `balance NUMERIC(15,2)`, `is_credit_card`, `is_hidden`,
`is_balance_masked`, `is_interest_bearing` (ví sinh lời, nhắc cập nhật số dư sau 30 ngày; migration `20261207120000`), `color`, `icon`,
`created_at`, `updated_at`.
- **Client không ghi được `balance`** (quyền theo cột): INSERT chỉ được các cột `id, user_id, name, color, icon, is_credit_card,
  is_hidden, is_balance_masked, is_interest_bearing`; UPDATE chỉ được `name, color, icon, is_credit_card, is_hidden, is_balance_masked,
  is_interest_bearing, updated_at`.
  Tạo ví kèm số dư dùng `create_wallet`, sửa số dư dùng `adjust_wallet_balance`.

### `categories`
`id`, `user_id`, `name`, `type` ∈ {INCOME, EXPENSE}, `icon`, `created_at`

### `debt_partners`
`id`, `user_id`, `name`, `created_at`. Không có ràng buộc unique tên (BUG-006). `save_transaction` dùng lại đối tác
có tên trùng (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối) thay vì tạo mới.

### `transactions`
| Cột | Ghi chú |
|---|---|
| `id`, `user_id` | |
| `wallet_id` | → wallets, **ON DELETE CASCADE** |
| `to_wallet_id` | → wallets, ON DELETE SET NULL. Chỉ dùng cho TRANSFER (loại khác bị trigger đặt NULL) |
| `category_id` | → categories, SET NULL. Bị đặt NULL với DEBT_REPAYMENT và ADJUSTMENT |
| `debt_partner_id` | → debt_partners, SET NULL. Bắt buộc với DEBT_LENT/BORROWED. Với DEBT_REPAYMENT tự lấy từ khoản gốc |
| `amount NUMERIC(15,2)` | `CHECK amount >= 0` (cũ). Trigger kiểm cho mọi dòng ghi mới và mọi lần đổi số tiền: **số nguyên VND > 0**, không NaN |
| `type` | INCOME, EXPENSE, TRANSFER, DEBT_LENT, DEBT_BORROWED, DEBT_REPAYMENT, **ADJUSTMENT** |
| `direction SMALLINT` | **Mới.** +1 / −1, bắt buộc với DEBT_REPAYMENT và ADJUSTMENT, NULL với loại khác (CHECK). Với lần trả nợ: lấy từ khoản gốc (cho vay +1, đi vay −1) và lưu cố định |
| `repays_transaction_id` | **Mới.** → transactions. Lần trả trỏ tới khoản nợ gốc. Một khoản nợ có nhiều lần trả |
| `status` | COMPLETED, PENDING. **Do trigger tính**, client không tự đặt được. Nợ: COMPLETED khi tổng trả ≥ gốc |
| `due_date`, `description`, `note` | |
| `repaid_by_transaction_id` | Cột cũ, **ngừng dùng** sau M2 (xóa ở migration sau, BACKLOG K2) |
| `wallet_balance_after`, `to_wallet_balance_after` | Trigger tính |
| `source` | `manual` (mặc định) hoặc `notification`. Client (role authenticated) không được tự đặt `notification` |
| `created_at`, `updated_at` | `created_at` là thời điểm giao dịch và quyết định thứ tự lịch sử. Mặc định `clock_timestamp()` |

### `chat_messages`
`id`, `user_id`, `sender` ∈ {user, ai}, `text`, `confirmation_card JSONB`, `created_at`. RLS theo user.

## Ảnh hưởng lên số dư (chỉ phụ thuộc chính dòng đó, N2)
| Loại | Ví nguồn | Ví đích |
|---|---|---|
| INCOME, DEBT_BORROWED | + amount | |
| EXPENSE, DEBT_LENT | − amount | |
| TRANSFER | − amount | + amount |
| DEBT_REPAYMENT, ADJUSTMENT | `direction` × amount | |

Hàm `tx_effect(type, amount, direction)` trả về cột "Ví nguồn".

## Trigger và hàm
### Trigger trên `transactions`
| Trigger | Khi nào | Làm gì |
|---|---|---|
| `tx_before_write` | BEFORE INSERT, UPDATE của các cột nghiệp vụ | Kiểm tra và chuẩn hóa: số tiền > 0, ví/ví đích/danh mục/đối tác thuộc đúng user, TRANSFER hợp lệ, lần trả phải trỏ tới khoản nợ (lấy `direction` và đối tác từ khoản gốc), không đổi loại/đối tác của khoản nợ đã có lần trả, không hạ gốc dưới số đã trả, tự tính `status` |
| `tx_before_delete` | BEFORE DELETE | Từ chối xóa khoản nợ đã có lần trả |

Khi đang **xóa tài khoản** (cascade từ `auth.users`), các kiểm tra nghiệp vụ ở trên và kiểm tra số dư âm được bỏ qua để việc xóa không bị chặn.
| `tx_after_balance` | AFTER INSERT, DELETE, UPDATE của cột ảnh hưởng số dư | Gỡ ảnh hưởng cũ, áp ảnh hưởng mới lên `wallets.balance` (khóa ví theo thứ tự id). Chặn khi ví thường **giảm** xuống dưới 0 (Q5, Q14), trừ `source = notification`. Tính lại lịch sử số dư các ví liên quan |
| `tx_after_debt_status` | AFTER thay đổi lần trả | Tính lại trạng thái khoản nợ gốc (cũ và mới) |

Cập nhật chỉ cột `wallet_balance_after` (khi tính lại lịch sử) không kích hoạt lại các trigger trên, nhờ dùng `UPDATE OF <cột>`.

### Trigger khác
| Trigger | Làm gì |
|---|---|
| `on_auth_user_created` → `handle_new_user()` | Tạo "Ví tiền mặt" (số dư 0) và 12 danh mục mặc định khi đăng ký |
| `wallet_before_update` | Không cho tắt cờ thẻ tín dụng khi ví đang âm |

### Hàm cho client (`supabase.rpc`, chạy với quyền người dùng, RLS áp dụng, `anon` không gọi được)
| Hàm | Làm gì |
|---|---|
| `save_transaction(p_rows jsonb, p_request_id uuid) → jsonb` | **App dùng hàm này** (BUG-015, migration `20261207130000`). Bọc quanh hàm 1 tham số: lưu `p_request_id` vào bảng `save_requests`; gọi lại cùng mã thì trả kết quả lần trước, không ghi thêm. Lần lưu lỗi thì mã bị hủy theo, gửi lại được |
| `save_transaction(p_rows jsonb) → jsonb` | Tạo hoặc sửa **một hoặc nhiều** dòng trong một transaction. Dòng mới làm tiền vào (INCOME, DEBT_BORROWED) được ghi trước (ca trả hộ Q21 không bị chặn khi ví ít tiền); id trả về theo thứ tự đầu vào. Mỗi phần tử: `id` (có = sửa), `type`, `amount`, `wallet_id`, `to_wallet_id`, `category_id`, `debt_partner_id`, `new_partner_name`, `repays_transaction_id`, `split` (lần trả mới, mặc định true), `due_date`, `description`, `note`. Khi sửa phải gửi đủ trường. Trả về mảng id |
| `delete_transaction(p_id)` | Xóa một dòng (trigger hoàn số dư, cập nhật nợ gốc) |
| `adjust_wallet_balance(p_wallet_id, p_new_balance, p_note, p_expected_balance)` → uuid | Ghi một dòng ADJUSTMENT "Balance adjustment" cho phần chênh lệch. Trả NULL nếu không đổi. `p_expected_balance` (tùy chọn) khác số dư thật thì lỗi `BALANCE_CHANGED` |
| `update_transaction_details(p_id, p_category_id, p_description, p_note)` | Chỉ đổi danh mục (phải cùng loại thu/chi, của mình), mô tả, ghi chú; NULL/trống = giữ nguyên. Không đụng tiền |
| `create_wallet(p_name, p_initial_balance, p_is_credit_card, p_is_hidden, p_is_balance_masked, p_color, p_icon)` → uuid | Tạo ví số dư 0, kèm ADJUSTMENT "Initial balance" nếu có số dư ban đầu |
| `plan_repayment(p_debt_id, p_amount)` → bảng (debt_id, amount) | Cách chia một lần trả (Q11): khoản được chọn trước, rồi các khoản cùng chiều còn nợ của đối tác từ cũ đến mới; phần dư gắn vào khoản cuối. Dùng để xem trước trên thẻ xác nhận |
| `debt_paid(p_debt_id)` → numeric | Tổng đã trả của một khoản nợ |

### Hàm nội bộ (client không gọi được)
`recalc_wallet_history(wallet_id)` (tính lại "số dư sau giao dịch" bằng một câu UPDATE, chỉ ghi dòng thật sự đổi), `_user_exists(user_id)`,
`_migrate_legacy_money_data()` (chuyển dữ liệu cũ; tắt trigger trong lúc chuyển, số dư không đổi; chạy lại an toàn).

## Mã lỗi
Hàm và trigger báo lỗi bằng `RAISE EXCEPTION` (SQLSTATE `P0001`): `message` là mã dưới đây, `details` là JSON cho giao diện.

| Mã | Khi nào | `details` |
|---|---|---|
| `INSUFFICIENT_BALANCE` | Ví thường giảm xuống dưới 0 | `wallet_id`, `wallet_name`, `balance` (số dư trước), `change` |
| `INVALID_AMOUNT` | Số tiền ≤ 0, thiếu, NaN hoặc không phải số nguyên | `amount` |
| `INVALID_TRANSFER` | Thiếu ví đích hoặc chuyển cho chính nó | `reason` |
| `WALLET_NOT_OWNED`, `CATEGORY_NOT_OWNED`, `PARTNER_NOT_OWNED` | Tham chiếu dữ liệu không thuộc user | `wallet_id` |
| `PARTNER_REQUIRED` | Khoản nợ không có đối tác | |
| `REPAYMENT_TARGET_INVALID` | Lần trả không trỏ tới khoản nợ hợp lệ | `reason` |
| `DEBT_HAS_REPAYMENTS` | Xóa khoản nợ đã có lần trả | `debt_id` |
| `DEBT_AMOUNT_BELOW_PAID` | Hạ số gốc dưới số đã trả | `paid` |
| `DEBT_LOCKED` | Đổi loại hoặc đối tác của khoản nợ đã có lần trả | `paid` |
| `INVALID_ADJUSTMENT` | ADJUSTMENT thiếu chiều | |
| `CREDIT_FLAG_NEGATIVE` | Tắt cờ thẻ tín dụng khi ví đang âm | `balance` |
| `SOURCE_NOT_ALLOWED` | Client tự gắn `source = notification` | |
| `NOT_AUTHENTICATED`, `TRANSACTION_NOT_FOUND`, `WALLET_NOT_FOUND`, `INVALID_PAYLOAD` | | |

Quyền ghi `wallets.balance` bị từ chối trả lỗi Postgres `42501` (permission denied).

## RLS
- `wallets`, `categories`, `debt_partners`, `transactions`, `chat_messages`: `auth.uid() = user_id` cho mọi thao tác.
- Trigger chạy `SECURITY DEFINER` (để cập nhật số dư) nhưng tự kiểm tra ví, danh mục, đối tác, khoản nợ thuộc đúng user.

## Bổ sung 2026-12-07 (migration `20261207130000`)
- Bảng `save_requests (user_id, request_id, result, created_at)`, khóa chính `(user_id, request_id)`, RLS chỉ thấy dòng của mình.
  Chưa dọn dòng cũ (mỗi lần lưu một dòng nhỏ).
- Trigger `wallet_before_delete`: ví có giao dịch (trừ ADJUSTMENT của chính nó) hoặc là ví đích của chuyển ví thì không xóa được
  (`WALLET_HAS_TRANSACTIONS`). Trigger `partner_before_delete`: đối tác có giao dịch thì không xóa được (`PARTNER_HAS_TRANSACTIONS`).
  Cả hai bỏ qua khi đang xóa tài khoản.

## Đồng bộ ngân hàng (migration `20261209100000`, mốc S1)
| Bảng | Cột chính | Quyền |
|---|---|---|
| `sync_keys` | `user_id` (PK), `key_hash` (SHA-256, unique), `created_at` | Người dùng đọc/xóa của mình; chỉ tạo qua `rotate_sync_key()` |
| `parser_templates` | `user_id`, `app`, `template`, `type` (expense/income/ignore), `wallet_id`, `category_id`, `priority`, `enabled` | Người dùng toàn quyền trên mẫu của mình. Trigger chặn trỏ tới ví/danh mục của người khác (`WALLET_NOT_OWNED`, `CATEGORY_NOT_OWNED`) |
| `raw_notifications` | `user_id`, `app`, `text`, `text_hash`, `received_at`, `status` (pending/unparsed/ignored/duplicate/created/matched), `reason`, `template_id`, `transaction_id`, `amount`, `ref`, `bank_balance`, `balance_diff` | Người dùng đọc/xóa của mình. **Chỉ service role ghi** (edge function `notify`) |

| Hàm | Làm gì |
|---|---|
| `rotate_sync_key()` → text | Tạo khóa `bsk_` + 64 ký tự hex, lưu mã băm, thay khóa cũ. Trả khóa gốc đúng một lần |

pgTAP: `supabase/tests/008_bank_sync_s1.sql`. S2 sẽ thêm `save_synced_transaction` và `transactions.bank_matched_at`.

### Bổ sung S2 (migration `20261215100000`)
- `transactions.bank_matched_at`: dòng tự ghi đã được thông báo ngân hàng xác nhận (nhãn "Bank ✓").
- `raw_notifications.wallet_id`: ví mà thông báo đã ghi/khớp vào (để một dòng chuyển ví khớp được cả 2 phía).
- Người dùng chỉ xóa được thông báo `pending/unparsed/ignored/duplicate` (BUG-033). Mẫu chi/thu chỉ gắn danh mục cùng loại (`CATEGORY_TYPE_MISMATCH`).

| Hàm | Ai gọi | Làm gì |
|---|---|---|
| `save_synced_transaction(raw_id, template_id, amount, description, ref, bank_balance)` → text | **chỉ service role** | Chống trùng → khớp giao dịch tự ghi (±2 giờ, cùng ảnh hưởng lên ví) → nếu không thì tạo dòng `source = notification`. Ghi `balance_diff`. Trả `created/matched/duplicate/unparsed` |
| `ignore_notification(id)` | người dùng | Đánh dấu bỏ qua một thông báo `pending/unparsed` |
| Trigger `tx_clear_bank_match` | (tự động) | Đổi số tiền/ví/ví đích/loại của dòng có `bank_matched_at` thì xóa nhãn Bank ✓ (BUG-039) |
| `reorder_wallets(ids[])` → số ví đã sắp | người dùng | Lưu thứ tự ví (`wallets.sort_order` = vị trí trong mảng); ví người khác bị bỏ qua. Ví chưa sắp (`NULL`) xếp cuối theo ngày tạo |
| `mark_sync_reviewed(transaction_ids[])` → số dòng | người dùng | Đánh dấu đã xem (`raw_notifications.reviewed_at`) các thông báo `created/matched` của mình, cho thẻ tóm tắt Dashboard (Q40, Q41) |

pgTAP: `supabase/tests/009_bank_sync_s2.sql`.
