-- Đồng bộ ngân hàng: đánh dấu "đã xem" cho thẻ tóm tắt Dashboard (Q40, Q41).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.wallets (id, user_id, name, balance) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'VCB', 100000);
insert into public.transactions (id, user_id, wallet_id, amount, type, status, description) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 1000, 'EXPENSE', 'COMPLETED', 't1'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 2000, 'EXPENSE', 'COMPLETED', 't2');
insert into public.raw_notifications (id, user_id, app, text, text_hash, status, transaction_id) values
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000000a', 'VCB', 'a', 'a', 'created', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-00000000000a', 'VCB', 'b', 'b', 'matched', '00000000-0000-0000-0000-0000000000f2'),
  ('00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-00000000000a', 'VCB', 'c', 'c', 'duplicate', '00000000-0000-0000-0000-0000000000f1');

select ok(not has_function_privilege('anon', 'public.mark_sync_reviewed(uuid[])', 'execute'), 'anon không gọi được');

-- B không đánh dấu được thông báo của A.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000b', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.mark_sync_reviewed(array['00000000-0000-0000-0000-0000000000f1']::uuid[]), 0, 'B: không đánh dấu được dòng của A');

-- A đánh dấu: chỉ dòng created/matched, dòng duplicate giữ nguyên.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
select is(public.mark_sync_reviewed(array['00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2']::uuid[]), 2,
  'A: đánh dấu 2 dòng created/matched');
select is(public.mark_sync_reviewed(array['00000000-0000-0000-0000-0000000000f1']::uuid[]), 0, 'Gọi lại: không đổi gì');
reset role;
select is((select count(*) from public.raw_notifications where reviewed_at is not null and user_id = '00000000-0000-0000-0000-00000000000a'), 2::bigint,
  'Dòng duplicate không bị đánh dấu');
select is((select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1'), 97000::numeric, 'Không đụng tới số dư');

select * from finish();
rollback;
