-- Chuyển dữ liệu kiểu cũ sang cấu trúc mới (ARCHITECTURE 2.2, cập nhật Q18-Q20):
-- số dư mọi ví KHÔNG đổi; khoản trả đã liên kết lấy chiều từ nợ gốc; khoản trả mồ côi giữ chiều trigger cũ đang áp.
-- Dữ liệu mô phỏng các ca thật trong docs/reference/production-data-check.md.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Dựng lại trạng thái "trước migration": không trigger mới, không ràng buộc mới (rollback ở cuối sẽ khôi phục).
alter table public.transactions disable trigger user;
alter table public.transactions drop constraint transactions_direction_check;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
-- Ví cũ: số dư nhập tay (không có giao dịch giải thích), một ví tên "Credit Card" chưa bật cờ và đang âm.
insert into public.wallets (id, user_id, name, balance, is_credit_card) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash', 1234567, false),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'Credit Card', -500000, false);
insert into public.debt_partners (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'P1'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000a', 'P2'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-00000000000a', 'P3'),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-00000000000a', 'P4'),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-00000000000a', 'P5');

insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, repaid_by_transaction_id, created_at) values
  -- Liên kết đúng kiểu cũ: nợ gốc trỏ tới lần trả
  ('00000000-0000-0000-0000-000000000a11', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 100000, 'DEBT_LENT', 'COMPLETED', '00000000-0000-0000-0000-000000000b11', '2026-07-01 10:00+00'),
  ('00000000-0000-0000-0000-000000000b11', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 100000, 'DEBT_REPAYMENT', 'COMPLETED', null, '2026-07-01 11:00+00'),
  -- Nợ "Paid" nhưng không có liên kết + khoản trả mồ côi cùng đối tác
  ('00000000-0000-0000-0000-000000000a12', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d2', 50000, 'DEBT_LENT', 'COMPLETED', null, '2026-07-02 10:00+00'),
  ('00000000-0000-0000-0000-000000000b12', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d2', 50000, 'DEBT_REPAYMENT', 'COMPLETED', null, '2026-07-02 11:00+00'),
  -- Mồ côi, đối tác đang có khoản đi vay PENDING → chiều −1
  ('00000000-0000-0000-0000-000000000a13', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d3', 200000, 'DEBT_BORROWED', 'PENDING', null, '2026-07-03 10:00+00'),
  ('00000000-0000-0000-0000-000000000b13', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d3', 30000, 'DEBT_REPAYMENT', 'COMPLETED', null, '2026-07-03 11:00+00'),
  -- Mồ côi, đối tác đang có khoản cho vay PENDING → chiều +1
  ('00000000-0000-0000-0000-000000000a14', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d4', 80000, 'DEBT_LENT', 'PENDING', null, '2026-07-04 10:00+00'),
  ('00000000-0000-0000-0000-000000000b14', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d4', 20000, 'DEBT_REPAYMENT', 'COMPLETED', null, '2026-07-04 11:00+00'),
  -- Liên kết, trả dư (23k nợ, trả 100k)
  ('00000000-0000-0000-0000-000000000a15', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d5', 23000, 'DEBT_LENT', 'COMPLETED', '00000000-0000-0000-0000-000000000b15', '2026-07-05 10:00+00'),
  ('00000000-0000-0000-0000-000000000b15', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d5', 100000, 'DEBT_REPAYMENT', 'COMPLETED', null, '2026-07-05 11:00+00');
-- Giao dịch 0đ (BUG-007) và chi tiêu trên ví "Credit Card" chưa bật cờ
insert into public.transactions (id, user_id, wallet_id, amount, type, status, created_at) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 0, 'EXPENSE', 'COMPLETED', '2026-07-06 10:00+00'),
  ('00000000-0000-0000-0000-000000000e02', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 500000, 'EXPENSE', 'COMPLETED', '2026-07-06 11:00+00');

create temp table before_bal as select id, balance from public.wallets;

alter table public.transactions enable trigger user;

-- ---------- Chạy chuyển dữ liệu ----------
select lives_ok($$ select public._migrate_legacy_money_data() $$, 'Chuyển dữ liệu chạy không lỗi trên dữ liệu kiểu cũ');

select is((select count(*) from public.wallets w join before_bal b using (id) where w.balance <> b.balance), 0::bigint,
  'Số dư mọi ví KHÔNG đổi một đồng nào');

create function pg_temp.t(i uuid) returns public.transactions language sql as
  $$ select * from public.transactions where id = i $$;

select is((pg_temp.t('00000000-0000-0000-0000-000000000b11')).repays_transaction_id, '00000000-0000-0000-0000-000000000a11'::uuid,
  'Khoản trả đã liên kết được trỏ ngược về nợ gốc');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b11')).direction, 1::smallint, 'Khoản trả của cho vay: direction +1');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b15')).direction, 1::smallint, 'Khoản trả dư đã liên kết: direction +1');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b12')).direction, (-1)::smallint,
  'Mồ côi, đối tác không còn khoản PENDING: direction −1 (mặc định của trigger cũ)');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b13')).direction, (-1)::smallint,
  'Mồ côi, đối tác đang có khoản đi vay PENDING: direction −1');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b14')).direction, 1::smallint,
  'Mồ côi, đối tác đang có khoản cho vay PENDING: direction +1');
select is((pg_temp.t('00000000-0000-0000-0000-000000000b12')).repays_transaction_id, null, 'Không tự ghép khoản trả mồ côi (Q18)');

select is((pg_temp.t('00000000-0000-0000-0000-000000000a11')).status, 'COMPLETED', 'Nợ đã trả đủ (có liên kết) vẫn COMPLETED');
select is((pg_temp.t('00000000-0000-0000-0000-000000000a15')).status, 'COMPLETED', 'Nợ được trả dư vẫn COMPLETED');
select is((pg_temp.t('00000000-0000-0000-0000-000000000a12')).status, 'PENDING', 'Nợ "Paid" không có lần trả nào được mở lại (Q13 = A)');
select is((pg_temp.t('00000000-0000-0000-0000-000000000e01')).amount, 0::numeric, 'Dòng 0đ cũ được giữ nguyên, không xóa dữ liệu');

select lives_ok($$ alter table public.transactions add constraint transactions_direction_check
  check (direction in (-1, 1) and type in ('DEBT_REPAYMENT', 'ADJUSTMENT')
         or direction is null and type not in ('DEBT_REPAYMENT', 'ADJUSTMENT')) $$,
  'Sau khi chuyển, mọi dòng thỏa ràng buộc direction (VALIDATE được)');

select is((select wallet_balance_after from public.transactions where id = '00000000-0000-0000-0000-000000000e01'),
  1234567::numeric(15,2), 'Lịch sử số dư được tính lại: dòng mới nhất của Cash = số dư ví');

-- ---------- Sau khi chuyển, sửa lần trả cũ không còn lệch (D4 trên dữ liệu cũ) ----------
update public.transactions set amount = 120000 where id = '00000000-0000-0000-0000-000000000b11';
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 1254567::numeric,
  'Sửa lần trả cũ 100k → 120k: ví +20k đúng chênh lệch');

select lives_ok($$ update public.transactions set description = 'Sửa mô tả' where id = '00000000-0000-0000-0000-000000000b12' $$,
  'Vẫn sửa được mô tả của khoản trả mồ côi cũ');
select lives_ok($$ select public._migrate_legacy_money_data() $$, 'Chạy lại lần hai vẫn an toàn');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 1254567::numeric,
  'Chạy lại không làm đổi số dư');

select * from finish();
rollback;
