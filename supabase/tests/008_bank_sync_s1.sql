-- Đồng bộ ngân hàng S1: khóa đồng bộ, RLS của sync_keys / raw_notifications / parser_templates (spec N7).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;

-- Dữ liệu do "edge function" (quyền hệ thống) ghi cho user A.
insert into public.raw_notifications (id, user_id, app, text, text_hash) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 'VCB', 'A secret notification', 'h');
insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'A wallet'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000b', 'B wallet');

set local role authenticated;

-- Khóa: tạo, chỉ lưu mã băm, tạo lại thì thay khóa cũ.
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
create temp table k1 as select public.rotate_sync_key() as k;
select ok((select k from k1) like 'bsk_%' and length((select k from k1)) = 68, 'rotate_sync_key trả khóa bsk_ + 64 ký tự');
select is((select key_hash from public.sync_keys), encode(sha256(convert_to((select k from k1), 'UTF8')), 'hex'),
  'DB chỉ lưu mã băm SHA-256 của khóa');
select isnt((select key_hash from public.sync_keys), (select k from k1), 'DB không lưu khóa gốc');
create temp table k2 as select public.rotate_sync_key() as k;
select is((select count(*) from public.sync_keys), 1::bigint, 'Mỗi tài khoản chỉ 1 khóa');
select is((select key_hash from public.sync_keys), encode(sha256(convert_to((select k from k2), 'UTF8')), 'hex'),
  'Tạo khóa mới thì khóa cũ hết hiệu lực');
select throws_ok($$ insert into public.sync_keys (user_id, key_hash) values (auth.uid(), 'x') $$, '42501', null,
  'Không tự chèn khóa trực tiếp được');

-- Mẫu: chỉ trỏ được tới ví của mình.
select lives_ok($$ insert into public.parser_templates (app, template, type, wallet_id)
  values ('VCB', '{amount}', 'expense', '00000000-0000-0000-0000-0000000000c1') $$, 'A tạo mẫu gắn ví của A');
select throws_ok($$ insert into public.parser_templates (app, template, type, wallet_id)
  values ('VCB', '{amount}', 'expense', '00000000-0000-0000-0000-0000000000c2') $$, 'P0001', 'WALLET_NOT_OWNED',
  'A không gắn mẫu vào ví của B được');
select throws_ok($$ insert into public.raw_notifications (user_id, app, text, text_hash)
  values (auth.uid(), 'x', 'fake', 'h') $$, '42501', null, 'Người dùng không tự chèn thông báo giả được');
select is((select count(*) from public.raw_notifications), 1::bigint, 'A thấy thông báo của mình');

-- User B không thấy, không sửa, không xóa được gì của A.
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select is((select count(*) from public.sync_keys), 0::bigint, 'RLS: B không thấy khóa của A');
select is((select count(*) from public.raw_notifications), 0::bigint, 'RLS: B không thấy thông báo của A');
select is((select count(*) from public.parser_templates), 0::bigint, 'RLS: B không thấy mẫu của A');
delete from public.raw_notifications where id = '00000000-0000-0000-0000-0000000000f1';
delete from public.sync_keys;
update public.parser_templates set template = 'hacked';

reset role;
select is((select count(*) from public.raw_notifications where user_id = '00000000-0000-0000-0000-00000000000a'), 1::bigint, 'B không xóa được thông báo của A');
select is((select count(*) from public.sync_keys where user_id = '00000000-0000-0000-0000-00000000000a'), 1::bigint, 'B không xóa được khóa của A');
select is((select count(*) from public.parser_templates where template = 'hacked'), 0::bigint, 'B không sửa được mẫu của A');

select * from finish();
rollback;
