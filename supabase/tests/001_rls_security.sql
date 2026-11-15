-- Phân quyền: RLS, quyền cột của wallets, không tham chiếu được dữ liệu của user khác (ARCHITECTURE 2.2, 3).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;

set local role authenticated;

-- User A tạo ví và có tiền (qua hàm DB).
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash');
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 1000000);

select is((select count(*) from public.wallets), 2::bigint,
  'Đối chứng RLS: user A thấy 2 ví của mình (ví test + ví mặc định khi đăng ký)');

-- T10: client không ghi thẳng được số dư.
select throws_ok(
  $$ update public.wallets set balance = 999 where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '42501', null, 'T10: client UPDATE wallets.balance bị từ chối');
select throws_ok(
  $$ insert into public.wallets (user_id, name, balance) values ('00000000-0000-0000-0000-00000000000a', 'x', 5000) $$,
  '42501', null, 'T10: client tạo ví kèm số dư bị từ chối (phải dùng create_wallet)');
select lives_ok(
  $$ update public.wallets set name = 'Tiền mặt' where id = '00000000-0000-0000-0000-0000000000c1' $$,
  'Client vẫn sửa được tên ví');

-- User B
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'B wallet');

select is((select count(*) from public.wallets where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint,
  'RLS: user B không thấy ví của user A');
update public.wallets set name = 'hacked' where user_id = '00000000-0000-0000-0000-00000000000a';
select throws_ok(
  $$ insert into public.wallets (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'fake') $$,
  '42501', null, 'RLS: user B không tạo được ví đứng tên user A');

select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'WALLET_NOT_OWNED', 'User B không ghi được giao dịch vào ví của user A');
select throws_ok(
  $$ select public.save_transaction('[{"type":"TRANSFER","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000b1",
       "to_wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'WALLET_NOT_OWNED', 'User B không chuyển tiền sang ví của user A');
select throws_ok(
  $$ select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 0) $$,
  'P0001', 'WALLET_NOT_FOUND', 'User B không điều chỉnh được số dư ví của user A');
select throws_ok(
  $$ insert into public.transactions (user_id, wallet_id, amount, type, status, source)
     values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 1000, 'EXPENSE', 'COMPLETED', 'notification') $$,
  'P0001', 'SOURCE_NOT_ALLOWED', 'Client không tự gắn nhãn "đồng bộ ngân hàng" để né kiểm tra số dư');

select pg_temp.login(null);
select throws_ok($$ select public.delete_transaction(gen_random_uuid()) $$, 'P0001', 'NOT_AUTHENTICATED',
  'Hàm DB từ chối khi chưa đăng nhập');

reset role;
select is((select count(*) from public.wallets where name = 'hacked'), 0::bigint, 'RLS: user B không sửa được ví của user A');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 1000000::numeric,
  'Số dư ví user A không bị ảnh hưởng bởi các thao tác của user B');
select ok(not has_function_privilege('authenticated', 'public._migrate_legacy_money_data()', 'execute'),
  'Client không gọi được hàm chuyển dữ liệu');
select ok(not has_function_privilege('authenticated', 'public.recalc_wallet_history(uuid)', 'execute'),
  'Client không gọi được hàm tính lại lịch sử số dư');
select ok(not has_function_privilege('anon', 'public.save_transaction(jsonb)', 'execute'),
  'Người chưa đăng nhập (anon) không gọi được save_transaction');

select * from finish();
rollback;
