-- Mô tả hành vi HIỆN TẠI (trước đại tu) của trigger số dư.
-- Mục đích: có lưới an toàn trước khi sửa logic tiền ở M2. Lỗi đã biết được đánh dấu bằng todo().
-- Mỗi giao dịch có created_at tăng dần để thứ tự "số dư sau giao dịch" không phụ thuộc thứ tự id.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- ---------- Dữ liệu ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

insert into public.wallets (id, user_id, name, balance, is_credit_card) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash', 0, false),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'Bank', 0, false),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000000a', 'Credit', 0, true);

insert into public.debt_partners (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Huy'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000a', 'Nam');

create or replace function pg_temp.bal(p uuid) returns numeric language sql as
  $$ select balance from public.wallets where id = p $$;

-- ---------- Thu / chi / chuyển ví ----------
insert into public.transactions (id, user_id, wallet_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', 1000000, 'INCOME', 'COMPLETED', '2026-01-01 00:00:01+00');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1000000::numeric, 'INCOME cộng vào ví');

insert into public.transactions (id, user_id, wallet_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', 200000, 'EXPENSE', 'COMPLETED', '2026-01-01 00:00:02+00');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 800000::numeric, 'EXPENSE trừ khỏi ví');

insert into public.transactions (id, user_id, wallet_id, to_wallet_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', 300000, 'TRANSFER', 'COMPLETED',
        '2026-01-01 00:00:03+00');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 500000::numeric, 'TRANSFER trừ ví nguồn');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 300000::numeric, 'TRANSFER cộng ví đích');

update public.transactions set amount = 250000 where id = '00000000-0000-0000-0000-000000000102';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 450000::numeric, 'Sửa số tiền chi tiêu: số dư cập nhật theo chênh lệch');

delete from public.transactions where id = '00000000-0000-0000-0000-000000000102';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 700000::numeric, 'Xóa chi tiêu: hoàn lại số dư');

select is(
  (select wallet_balance_after from public.transactions where id = '00000000-0000-0000-0000-000000000103'),
  700000::numeric, 'Số dư sau giao dịch của giao dịch mới nhất (theo created_at) = số dư ví nguồn');
select is(
  (select to_wallet_balance_after from public.transactions where id = '00000000-0000-0000-0000-000000000103'),
  300000::numeric, 'Số dư sau giao dịch của ví đích được ghi');

delete from public.transactions where id = '00000000-0000-0000-0000-000000000103';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1000000::numeric, 'Xóa TRANSFER: hoàn tiền ví nguồn');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 0::numeric, 'Xóa TRANSFER: trừ lại ví đích');

-- ---------- Thẻ tín dụng ----------
insert into public.transactions (user_id, wallet_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c3', 500000, 'EXPENSE', 'COMPLETED',
        '2026-01-01 00:00:04+00');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c3'), -500000::numeric, 'Thẻ tín dụng âm khi chi');

-- ---------- Nợ: Huy ----------
insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 100000, 'DEBT_LENT', 'PENDING',
        '2026-01-01 00:00:05+00');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 900000::numeric, 'Cho vay trừ ví');

-- Mô phỏng luồng client hiện tại: tạo giao dịch trả, rồi cập nhật khoản gốc.
insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 100000, 'DEBT_REPAYMENT', 'COMPLETED',
        '2026-01-01 00:00:06+00');
update public.transactions set status = 'COMPLETED', repaid_by_transaction_id = '00000000-0000-0000-0000-000000000202'
where id = '00000000-0000-0000-0000-000000000201';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1000000::numeric, 'Người vay trả lại: cộng ví');

-- ---------- Nợ: Nam (xóa lần trả) ----------
insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d2', 50000, 'DEBT_LENT', 'PENDING',
        '2026-01-01 00:00:07+00');
insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, created_at)
values ('00000000-0000-0000-0000-000000000302', '00000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d2', 50000, 'DEBT_REPAYMENT', 'COMPLETED',
        '2026-01-01 00:00:08+00');
update public.transactions set status = 'COMPLETED', repaid_by_transaction_id = '00000000-0000-0000-0000-000000000302'
where id = '00000000-0000-0000-0000-000000000301';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1000000::numeric, 'Nam vay 50k rồi trả 50k: ví về như cũ');

delete from public.transactions where id = '00000000-0000-0000-0000-000000000302';
select is((select status from public.transactions where id = '00000000-0000-0000-0000-000000000301'), 'PENDING',
  'Xóa lần trả: khoản nợ gốc quay về PENDING');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 950000::numeric, 'Xóa lần trả: ví trừ lại 50k');

-- ---------- D4: sửa số tiền lần trả của Huy 100k -> 120k. Đúng ra ví phải +20k ----------
select todo('LỖI ĐÃ BIẾT (Q4/D4): trigger đoán lại hướng tiền khi sửa giao dịch trả nợ, sửa ở M2', 1);
update public.transactions set amount = 120000 where id = '00000000-0000-0000-0000-000000000202';
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 970000::numeric, 'D4: sửa số tiền lần trả chỉ đổi đúng phần chênh lệch');

-- ---------- Ràng buộc hiện tại ----------
-- HIỆN TẠI DB chưa chặn số dư âm cho ví thường (M2 sẽ đổi test này).
select lives_ok(
  $$ insert into public.transactions (user_id, wallet_id, amount, type, status)
     values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 9999999, 'EXPENSE', 'COMPLETED') $$,
  'HIỆN TẠI: DB chưa chặn ví thường xuống âm');

-- ---------- RLS (có đối chứng) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*) from public.wallets), 4::bigint,
  'Đối chứng RLS: user A thấy đúng 4 ví của mình (3 ví test + ví mặc định)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from public.wallets where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint,
  'RLS: user B không thấy ví của user A');
update public.wallets set name = 'hacked' where user_id = '00000000-0000-0000-0000-00000000000a';
select throws_ok(
  $$ insert into public.wallets (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'fake') $$,
  '42501', null, 'RLS: user B không tạo được ví đứng tên user A');
reset role;
select is((select count(*) from public.wallets where name = 'hacked'), 0::bigint,
  'RLS: user B không sửa được ví của user A');

select * from finish();
rollback;
