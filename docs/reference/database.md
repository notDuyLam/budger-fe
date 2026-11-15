# Database: chi tiết kỹ thuật

> Tài liệu tra cứu, mô tả **hiện trạng** (đọc từ các file SQL ngày 2026-11-14). Quyết định về data model nằm ở
> `docs/ARCHITECTURE.md` mục 2. Mọi thay đổi DB phải hỏi người dùng (`.claude/rules/decisions-policy.md`).

## Nguồn SQL (theo thứ tự đã chạy)
| File | Nội dung | Cách chạy |
|---|---|---|
| `supabase/legacy/schema.sql` | 4 bảng gốc, RLS, trigger tạo ví và danh mục mặc định khi đăng ký | Tay, SQL Editor |
| `supabase/legacy/wallet_balance_trigger.sql` | Cột `note`, hàm `get_transaction_delta`, trigger cập nhật số dư, trigger hoàn PENDING khi xóa trả nợ | Tay |
| `supabase/legacy/migration_phase6.sql` | Cột ví (`is_credit_card`, `is_hidden`, `color`, `icon`), `categories.icon`, `transactions.to_wallet_id`, trigger hỗ trợ TRANSFER, bảng `chat_messages` | Tay |
| `supabase/legacy/migration_phase7_balance_history.sql` | `wallet_balance_after`, `to_wallet_balance_after`, hàm `recalculate_wallet_balances`, thay trigger | Tay |
| `supabase/migrations/20261003150910_raw_notifications.sql` | `transactions.source`, bảng `raw_notifications` | Supabase CLI |
| `supabase/migrations/20261004163500_parser_templates.sql` | Bảng `parser_templates` | Supabase CLI |
| `supabase/migrations/20261004165200_add_ignore_type.sql` | Thêm loại `ignore` cho mẫu | Supabase CLI |
| _(không có file)_ | `wallets.is_balance_masked` | Không rõ, có lẽ thêm qua Dashboard |

**Từ M1 (2026-11-15):** 4 file chạy tay ở trên đã chuyển vào `supabase/legacy/` (chỉ để tham khảo). Nội dung của chúng được gộp,
theo đúng thứ tự, vào migration **baseline tạm** `supabase/migrations/20260101000000_baseline.sql`, cộng thêm cột `is_balance_masked`.
Baseline này sẽ được thay bằng dump schema production khi có quyền truy cập (OPEN-QUESTIONS Q9).
Mọi thay đổi DB từ nay đều qua `supabase/migrations/`.
Lưu ý: 3 migration của đồng bộ ngân hàng vẫn **chưa commit** nhưng vẫn được áp lên DB local, vì chúng nằm cùng thư mục.

## Bảng
### `wallets`
`id`, `user_id` → auth.users (cascade), `name`, `balance NUMERIC(15,2)`, `is_credit_card`, `is_hidden`,
`is_balance_masked`, `color`, `icon`, `created_at`, `updated_at`

### `categories`
`id`, `user_id`, `name`, `type` ∈ {INCOME, EXPENSE}, `icon`, `created_at`

### `debt_partners`
`id`, `user_id`, `name`, `created_at`. Không có ràng buộc unique tên trong DB, trùng tên chỉ được chặn ở client.

### `transactions`
| Cột | Ghi chú |
|---|---|
| `id`, `user_id` | |
| `wallet_id` | → wallets, **ON DELETE CASCADE** (xóa ví là xóa luôn giao dịch của ví) |
| `to_wallet_id` | → wallets, ON DELETE SET NULL. Chỉ dùng cho TRANSFER |
| `category_id` | → categories, SET NULL |
| `debt_partner_id` | → debt_partners, SET NULL |
| `amount NUMERIC(15,2)` | `CHECK amount >= 0` |
| `type` | INCOME, EXPENSE, TRANSFER, DEBT_LENT, DEBT_BORROWED, DEBT_REPAYMENT |
| `status` | COMPLETED, PENDING |
| `due_date`, `description`, `note` | |
| `repaid_by_transaction_id` | → transactions, SET NULL |
| `wallet_balance_after`, `to_wallet_balance_after` | Trigger tính |
| `source` | mặc định `manual`, hoặc `notification` |
| `created_at`, `updated_at` | `created_at` được dùng làm thời điểm giao dịch |

### `chat_messages`
`id`, `user_id`, `sender` ∈ {user, ai}, `text`, `confirmation_card JSONB`, `created_at`. RLS theo user.

### `raw_notifications`
`id`, `app`, `text`, `dedupe_key UNIQUE`, `parsed`, `parse_error`, `expense_id` → transactions, `created_at`.
**Không có `user_id`.** RLS: mọi user đã đăng nhập được SELECT toàn bộ.

### `parser_templates`
`id`, `app`, `template`, `type` ∈ {expense, income, ignore}, `priority`, `enabled`, `created_at`.
**Không có `user_id`.** RLS bật, không có policy, nên chỉ service role truy cập được.

## Trigger và hàm
| Tên | Khi nào | Làm gì |
|---|---|---|
| `on_auth_user_created` → `handle_new_user()` | Sau khi tạo user | Tạo "Ví tiền mặt" và 12 danh mục mặc định |
| `on_transaction_changed` → `handle_transaction_changes_after()` | AFTER INSERT/UPDATE/DELETE transactions | Cộng hoặc trừ `wallets.balance` theo delta (và ví đích nếu TRANSFER), rồi gọi `recalculate_wallet_balances` cho các ví liên quan. Bỏ qua khi `pg_trigger_depth() > 1` |
| `get_transaction_delta(type, amount, partner)` | Trigger gọi | Trả về +/− số tiền. Riêng DEBT_REPAYMENT thì tìm khoản PENDING mới nhất của đối tác để đoán hướng |
| `recalculate_wallet_balances(wallet_id)` | Trigger gọi | Đi ngược từ số dư hiện tại qua **toàn bộ** giao dịch của ví (mới đến cũ) để ghi `*_balance_after` |
| `on_repayment_reversal` → `handle_debt_repayment_reversal()` | BEFORE UPDATE transactions | `repaid_by_transaction_id` chuyển từ có giá trị thành NULL thì set `status = PENDING` |

## RLS
- `wallets`, `categories`, `debt_partners`, `transactions`, `chat_messages`: `auth.uid() = user_id` cho mọi thao tác.
- `raw_notifications`: SELECT cho mọi user đã đăng nhập (`USING (true)`).
- `parser_templates`: không có policy, chỉ service role.
