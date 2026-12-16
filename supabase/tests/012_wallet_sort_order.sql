-- Sắp xếp ví: reorder_wallets chỉ sửa ví của chính mình, không đụng số dư.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.wallets (id, user_id, name, balance) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'A1', 100),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'A2', 200),
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000b', 'B1', 300);

select ok(not has_function_privilege('anon', 'public.reorder_wallets(uuid[])', 'execute'), 'anon không gọi được');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.reorder_wallets(array[
  '00000000-0000-0000-0000-0000000000c2',
  '00000000-0000-0000-0000-0000000000d1',
  '00000000-0000-0000-0000-0000000000c1']::uuid[]), 2, 'A: chỉ sắp được 2 ví của mình, ví của B bị bỏ qua');
select throws_ok($$update public.wallets set balance = 1 where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '42501', null, 'Quyền sửa sort_order không mở quyền sửa balance');
reset role;

select is((select sort_order from public.wallets where id = '00000000-0000-0000-0000-0000000000c2'), 1, 'A2 đứng đầu');
select is((select sort_order from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 3, 'A1 theo vị trí trong mảng');
select is((select sort_order from public.wallets where id = '00000000-0000-0000-0000-0000000000d1'), null, 'Ví của B không đổi');
select is((select sum(balance) from public.wallets where user_id = '00000000-0000-0000-0000-00000000000a'), 300::numeric, 'Không đụng số dư');

select * from finish();
rollback;
