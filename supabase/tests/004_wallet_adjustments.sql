-- Spec dashboard-wallets.md: điều chỉnh số dư bằng giao dịch ADJUSTMENT (Q3), tạo ví kèm số dư ban đầu, cờ thẻ tín dụng.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;
create function pg_temp.bal(p uuid) returns numeric language sql as
  $$ select balance from public.wallets where id = p $$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

-- ---------- Tạo ví kèm số dư ban đầu ----------
insert into ids values ('w', public.create_wallet('Momo', 500000));
select is(pg_temp.bal((select id from ids where k = 'w')), 500000::numeric, 'Tạo ví với số dư ban đầu 500k');
select results_eq(
  format($$ select type, direction, amount, description from public.transactions where wallet_id = '%s' $$, (select id from ids where k = 'w')),
  $$ values ('ADJUSTMENT'::text, 1::smallint, 500000::numeric(15,2), 'Initial balance'::text) $$,
  'Số dư ban đầu được ghi bằng một dòng ADJUSTMENT "Initial balance"');

insert into ids values ('empty', public.create_wallet('Empty'));
select is((select count(*) from public.transactions where wallet_id = (select id from ids where k = 'empty')), 0::bigint,
  'Tạo ví số dư 0 thì không có dòng điều chỉnh');

-- ---------- Điều chỉnh tăng / giảm ----------
select isnt(public.adjust_wallet_balance((select id from ids where k = 'w'), 800000, 'Quên ghi lương'), null, 'Điều chỉnh tăng trả về id dòng mới');
select is(pg_temp.bal((select id from ids where k = 'w')), 800000::numeric, 'Điều chỉnh tăng: số dư = số mới');
select results_eq(
  format($$ select direction, amount, note from public.transactions where wallet_id = '%s' and type = 'ADJUSTMENT'
            and description = 'Balance adjustment' $$, (select id from ids where k = 'w')),
  $$ values (1::smallint, 300000::numeric(15,2), 'Quên ghi lương'::text) $$,
  'Điều chỉnh tăng ghi ADJUSTMENT +300k kèm ghi chú');

select public.adjust_wallet_balance((select id from ids where k = 'w'), 450000);
select is(pg_temp.bal((select id from ids where k = 'w')), 450000::numeric, 'Điều chỉnh giảm: số dư = số mới');
select is((select count(*) from public.transactions where wallet_id = (select id from ids where k = 'w')
            and direction = -1 and amount = 350000), 1::bigint, 'Ví dụ spec: 800k → 450k ghi ADJUSTMENT −1, 350k');

select is(public.adjust_wallet_balance((select id from ids where k = 'w'), 450000), null, 'Số dư không đổi thì không tạo dòng');
select is((select count(*) from public.transactions where wallet_id = (select id from ids where k = 'w')), 3::bigint,
  'Vẫn chỉ có 3 dòng (ban đầu, tăng, giảm)');

-- ---------- Ví thường không được điều chỉnh về âm ----------
select throws_ok(
  format($$ select public.adjust_wallet_balance('%s', -1) $$, (select id from ids where k = 'w')),
  'P0001', 'INSUFFICIENT_BALANCE', 'Điều chỉnh ví thường về số âm bị từ chối');
select throws_ok(
  $$ select public.create_wallet('Âm', -100) $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'Tạo ví thường với số dư âm bị từ chối');
select is((select count(*) from public.wallets where name = 'Âm'), 0::bigint, 'Ví không được tạo khi số dư ban đầu bị từ chối');

-- ---------- Thẻ tín dụng ----------
insert into ids values ('cc', public.create_wallet('Visa', -2000000, true));
select is(pg_temp.bal((select id from ids where k = 'cc')), -2000000::numeric, 'Thẻ tín dụng được tạo với dư nợ (số âm)');
select throws_ok(
  format($$ update public.wallets set is_credit_card = false where id = '%s' $$, (select id from ids where k = 'cc')),
  'P0001', 'CREDIT_FLAG_NEGATIVE', 'Không tắt được cờ thẻ tín dụng khi ví đang âm');
select public.adjust_wallet_balance((select id from ids where k = 'cc'), 0);
select lives_ok(
  format($$ update public.wallets set is_credit_card = false where id = '%s' $$, (select id from ids where k = 'cc')),
  'Ví về 0 thì tắt được cờ thẻ tín dụng');

-- ---------- Lịch sử số dư của dòng điều chỉnh ----------
select is((select wallet_balance_after from public.transactions where wallet_id = (select id from ids where k = 'w')
           and direction = -1 and amount = 350000), 450000::numeric(15,2), 'Dòng điều chỉnh có "số dư sau giao dịch"');

select * from finish();
rollback;
