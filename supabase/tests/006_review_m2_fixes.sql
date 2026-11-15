-- Test hồi quy cho các phát hiện của reviewer M2 (#1, #2, #3, #5, #6, #7, #8) và vài ca còn thiếu.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;
create function pg_temp.bal(p uuid) returns numeric language sql as
  $$ select balance from public.wallets where id = p $$;
create function pg_temp.save1(j jsonb) returns uuid language sql as
  $$ select (public.save_transaction(jsonb_build_array(j))->>0)::uuid $$;
-- N1: số dư phải bằng tổng ảnh hưởng của mọi giao dịch
create function pg_temp.effect_sum(p uuid) returns numeric language sql as $$
  select coalesce(sum(case when wallet_id = p then public.tx_effect(type, amount, direction) else 0 end
                    + case when type = 'TRANSFER' and to_wallet_id = p then amount else 0 end), 0)
  from public.transactions where wallet_id = p or to_wallet_id = p $$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'Small');
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 1000000);
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c2', 10000);
insert into public.debt_partners (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Huy');

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values ('lent', pg_temp.save1('{"type":"DEBT_LENT","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","debt_partner_id":"00000000-0000-0000-0000-0000000000d1"}'));
insert into ids values ('borrowed', pg_temp.save1('{"type":"DEBT_BORROWED","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","debt_partner_id":"00000000-0000-0000-0000-0000000000d1"}'));
insert into ids values ('rep', (public.save_transaction(jsonb_build_array(jsonb_build_object('type', 'DEBT_REPAYMENT',
  'amount', 50000, 'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'repays_transaction_id', (select id from ids where k = 'lent'))))->>0)::uuid);
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1050000::numeric, 'Chuẩn bị: cho vay 100k, đi vay 100k, nhận trả 50k');

-- ---------- #1: đổi khoản gốc của lần trả bằng UPDATE thẳng ----------
update public.transactions set repays_transaction_id = (select id from ids where k = 'borrowed')
where id = (select id from ids where k = 'rep');
select is((select direction from public.transactions where id = (select id from ids where k = 'rep')), (-1)::smallint,
  '#1: lần trả chuyển sang khoản đi vay thì đổi chiều thành −1');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 950000::numeric, '#1: số dư ví đổi theo chiều mới (−100k)');
select is(pg_temp.effect_sum('00000000-0000-0000-0000-0000000000c1'), pg_temp.bal('00000000-0000-0000-0000-0000000000c1'),
  '#1: N1 vẫn đúng (số dư = tổng giao dịch)');
select is((select status from public.transactions where id = (select id from ids where k = 'lent')), 'PENDING',
  '#1: khoản cho vay cũ được tính lại (không còn lần trả)');
select is(public.debt_paid((select id from ids where k = 'borrowed')), 50000::numeric, '#1: khoản đi vay nhận lần trả');

-- ---------- #2: khoản nợ đã có lần trả không đổi được sang loại khác ----------
select throws_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"EXPENSE","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
         (select id from ids where k = 'borrowed')),
  'P0001', 'DEBT_LOCKED', '#2: đổi khoản nợ đã có lần trả sang EXPENSE bị từ chối');
select throws_ok(
  format($$ update public.transactions set type = 'INCOME' where id = '%s' $$, (select id from ids where k = 'borrowed')),
  'P0001', 'DEBT_LOCKED', '#2: đổi sang INCOME bằng UPDATE thẳng cũng bị từ chối');
select lives_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"EXPENSE","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
         (select id from ids where k = 'lent')),
  '#2: khoản nợ chưa có lần trả thì vẫn đổi loại được');

-- ---------- #3: Q21 khi ví có ít hơn số tiền ----------
create temp table q21 as select public.save_transaction(
  '[{"type":"EXPENSE","amount":30000,"wallet_id":"00000000-0000-0000-0000-0000000000c2","description":"Bánh mì"},
    {"type":"DEBT_BORROWED","amount":30000,"wallet_id":"00000000-0000-0000-0000-0000000000c2","new_partner_name":"Bảo"}]') as r;
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 10000::numeric, '#3: ví 10k ghi "nợ Bảo 30k tiền bánh mì": lưu được, số dư không đổi');
select is((select type from public.transactions where id = ((select r from q21)->>0)::uuid), 'EXPENSE',
  '#3: id trả về theo thứ tự đầu vào (dòng đầu là EXPENSE)');
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":30000,"wallet_id":"00000000-0000-0000-0000-0000000000c2"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', '#3: chi 30k đơn lẻ từ ví 10k vẫn bị chặn');

-- ---------- #6: NaN, số lẻ ----------
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":"NaN","wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_AMOUNT', '#6: số tiền NaN bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":1000.5,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_AMOUNT', '#6: số tiền lẻ (không phải số nguyên VND) bị từ chối');
select throws_ok(
  $$ select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 'NaN') $$,
  'P0001', 'INVALID_AMOUNT', '#6: điều chỉnh số dư thành NaN bị từ chối');
select throws_ok(
  format($$ select * from public.plan_repayment('%s', 'NaN') $$, (select id from ids where k = 'borrowed')),
  'P0001', 'INVALID_AMOUNT', '#6: xem trước chia khoản trả với NaN bị từ chối');
select ok(pg_temp.bal('00000000-0000-0000-0000-0000000000c1') <> 'NaN'::numeric, '#6: số dư ví không bị NaN');

-- ---------- #7: người dùng sửa giao dịch đồng bộ ngân hàng thì vẫn bị kiểm số dư âm ----------
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
with x as (insert into public.transactions (user_id, wallet_id, amount, type, status, source)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 5000, 'EXPENSE', 'COMPLETED', 'notification')
  returning id)
insert into ids select 'notif', id from x;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select throws_ok(
  format($$ update public.transactions set amount = 5000000 where id = '%s' $$, (select id from ids where k = 'notif')),
  'P0001', 'INSUFFICIENT_BALANCE', '#7: sửa giao dịch đồng bộ làm ví thường âm thì bị chặn');

-- ---------- Ca thiếu: trả vào khoản đã Paid ----------
select public.save_transaction(jsonb_build_array(jsonb_build_object('type', 'DEBT_REPAYMENT', 'amount', 50000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'repays_transaction_id', (select id from ids where k = 'borrowed'))));
select is((select status from public.transactions where id = (select id from ids where k = 'borrowed')), 'COMPLETED',
  'Trả đủ khoản đi vay (50k + 50k)');
select is(jsonb_array_length(public.save_transaction(jsonb_build_array(jsonb_build_object('type', 'DEBT_REPAYMENT', 'amount', 20000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'repays_transaction_id', (select id from ids where k = 'borrowed'))))), 1,
  'Trả thêm vào khoản đã Paid: ghi thành trả dư trên chính khoản đó');
select is(public.debt_paid((select id from ids where k = 'borrowed')), 120000::numeric, 'Khoản đi vay: đã trả 120k (dư 20k)');
select is(pg_temp.effect_sum('00000000-0000-0000-0000-0000000000c1'), pg_temp.bal('00000000-0000-0000-0000-0000000000c1'),
  'N1 vẫn đúng sau mọi thao tác');

-- ---------- #8: khoản trả mồ côi cũ không lật được chiều ----------
reset role;
alter table public.transactions disable trigger user;
insert into public.transactions (id, user_id, wallet_id, debt_partner_id, amount, type, status, direction) values
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000d1', 1000, 'DEBT_REPAYMENT', 'COMPLETED', -1);
alter table public.transactions enable trigger user;
update public.transactions set direction = 1 where id = '00000000-0000-0000-0000-000000000f01';
select is((select direction from public.transactions where id = '00000000-0000-0000-0000-000000000f01'), (-1)::smallint,
  '#8: không sửa thẳng được chiều của khoản trả mồ côi cũ');

-- ---------- #5: xóa tài khoản (cascade) không bị chặn ----------
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000c');
insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000c', 'C1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000000c', 'C2');
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000e1', 500000);
select public.save_transaction('[{"type":"TRANSFER","amount":300000,"wallet_id":"00000000-0000-0000-0000-0000000000e1","to_wallet_id":"00000000-0000-0000-0000-0000000000e2"}]');
select public.save_transaction('[{"type":"EXPENSE","amount":250000,"wallet_id":"00000000-0000-0000-0000-0000000000e2"}]');
create temp table c_debt as select pg_temp.save1('{"type":"DEBT_LENT","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000e1","new_partner_name":"X"}') as id;
grant all on c_debt to authenticated;
select public.save_transaction(jsonb_build_array(jsonb_build_object('type', 'DEBT_REPAYMENT', 'amount', 40000,
  'wallet_id', '00000000-0000-0000-0000-0000000000e2', 'repays_transaction_id', (select id from c_debt))));
reset role;
select lives_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-00000000000c' $$,
  '#5: xóa tài khoản có chuyển ví, nợ đã trả, đối tác thì không bị chặn');
select is((select count(*) from public.transactions where user_id = '00000000-0000-0000-0000-00000000000c'), 0::bigint,
  '#5: mọi giao dịch của tài khoản bị xóa');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), (select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'),
  '#5: ví của user khác không bị ảnh hưởng');

select * from finish();
rollback;
