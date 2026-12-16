-- BUG-039 (bỏ nhãn Bank ✓ khi sửa tiền), update_transaction_details, adjust_wallet_balance kiểm số dư cũ.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.wallets (id, user_id, name, balance) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'VCB', 0);
insert into public.categories (id, user_id, name, type) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Cafe', 'EXPENSE'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000a', 'Lương', 'INCOME'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-00000000000b', 'B cat', 'EXPENSE');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 100000);
select public.save_transaction(jsonb_build_array(jsonb_build_object(
  'type', 'EXPENSE', 'amount', 20000, 'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'description', 'cafe')));
reset role;
update public.transactions set bank_matched_at = now() where description = 'cafe';
set local role authenticated;
create temp table t on commit drop as select id from public.transactions where description = 'cafe';
grant select on t to authenticated;

-- update_transaction_details: chỉ đổi danh mục/mô tả/ghi chú, số dư và nhãn Bank ✓ giữ nguyên.
select lives_ok($$ select public.update_transaction_details((select id from t), '00000000-0000-0000-0000-0000000000d1', 'Cà phê', null) $$,
  'đổi danh mục + mô tả');
select is((select category_id from public.transactions where id = (select id from t)), '00000000-0000-0000-0000-0000000000d1'::uuid, 'danh mục đã đổi');
select is((select description from public.transactions where id = (select id from t)), 'Cà phê', 'mô tả đã đổi');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 80000::numeric, 'số dư không đổi');
select isnt((select bank_matched_at from public.transactions where id = (select id from t)), null, 'không đổi tiền thì giữ Bank ✓');
select lives_ok($$ select public.update_transaction_details((select id from t), null, '  ', null) $$, 'mô tả trống = giữ nguyên');
select is((select description from public.transactions where id = (select id from t)), 'Cà phê', 'mô tả vẫn giữ');
select throws_ok($$ select public.update_transaction_details((select id from t), '00000000-0000-0000-0000-0000000000d2') $$,
  'CATEGORY_NOT_OWNED', 'danh mục thu cho khoản chi bị từ chối');
select throws_ok($$ select public.update_transaction_details((select id from t), '00000000-0000-0000-0000-0000000000d3') $$,
  'CATEGORY_NOT_OWNED', 'danh mục của người khác bị từ chối');

-- BUG-039: đổi số tiền thì bỏ nhãn Bank ✓.
select public.save_transaction(jsonb_build_array(jsonb_build_object('id', (select id from t),
  'type', 'EXPENSE', 'amount', 25000, 'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'description', 'Cà phê')));
select is((select bank_matched_at from public.transactions where id = (select id from t)), null, 'BUG-039: đổi số tiền thì bỏ Bank ✓');

-- adjust_wallet_balance: số dư đang thấy khác số dư thật thì từ chối, không ghi gì.
select throws_ok($$ select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 50000, null, 80000) $$,
  'BALANCE_CHANGED', 'số dư đã đổi (75k, form thấy 80k) thì từ chối');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 75000::numeric, 'từ chối thì số dư giữ nguyên');
select isnt(public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 50000, null, 75000), null, 'khớp số dư thì điều chỉnh');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 50000::numeric, 'số dư mới 50k');

-- B không đổi được giao dịch của A.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000b', 'role', 'authenticated')::text, true);
select throws_ok($$ select public.update_transaction_details((select id from t), null, 'hack') $$,
  'TRANSACTION_NOT_FOUND', 'B không sửa được giao dịch của A');

select * from finish();
rollback;
