-- B1 mục B25: RLS của categories, debt_partners, chat_messages (001 chỉ kiểm wallets/transactions).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;

set local role authenticated;

-- User A tạo một dòng ở mỗi bảng.
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
insert into public.categories (id, user_id, name, type) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'A cat', 'EXPENSE');
insert into public.debt_partners (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000000a', 'A partner');
insert into public.chat_messages (id, user_id, sender, text) values
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-00000000000a', 'user', 'A secret chat');

select is((select count(*) from public.categories where id = '00000000-0000-0000-0000-0000000000e1'), 1::bigint,
  'Đối chứng: user A thấy danh mục của mình');

-- User B
select pg_temp.login('00000000-0000-0000-0000-00000000000b');

select is((select count(*) from public.categories where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint,
  'RLS: user B không thấy danh mục của user A');
select is((select count(*) from public.debt_partners where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint,
  'RLS: user B không thấy đối tác của user A');
select is((select count(*) from public.chat_messages where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint,
  'RLS: user B không thấy lịch sử chat của user A');

update public.categories set name = 'hacked' where id = '00000000-0000-0000-0000-0000000000e1';
update public.debt_partners set name = 'hacked' where id = '00000000-0000-0000-0000-0000000000e2';
update public.chat_messages set text = 'hacked' where id = '00000000-0000-0000-0000-0000000000e3';
delete from public.categories where id = '00000000-0000-0000-0000-0000000000e1';
delete from public.debt_partners where id = '00000000-0000-0000-0000-0000000000e2';
delete from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e3';

select throws_ok(
  $$ insert into public.categories (user_id, name, type) values ('00000000-0000-0000-0000-00000000000a', 'x', 'EXPENSE') $$,
  '42501', null, 'RLS: user B không tạo được danh mục đứng tên user A');
select throws_ok(
  $$ insert into public.debt_partners (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'x') $$,
  '42501', null, 'RLS: user B không tạo được đối tác đứng tên user A');
select throws_ok(
  $$ insert into public.chat_messages (user_id, sender, text) values ('00000000-0000-0000-0000-00000000000a', 'user', 'x') $$,
  '42501', null, 'RLS: user B không ghi được tin nhắn vào lịch sử chat của user A');

-- Quay lại user A: dữ liệu còn nguyên.
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select is((select name from public.categories where id = '00000000-0000-0000-0000-0000000000e1'), 'A cat',
  'Danh mục của A không bị B sửa hay xóa');
select is((select name from public.debt_partners where id = '00000000-0000-0000-0000-0000000000e2'), 'A partner',
  'Đối tác của A không bị B sửa hay xóa');
select is((select text from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e3'), 'A secret chat',
  'Tin nhắn của A không bị B sửa hay xóa');

-- Người chưa đăng nhập không đọc được gì.
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
select is((select count(*) from public.chat_messages), 0::bigint, 'anon không đọc được lịch sử chat');
select is((select count(*) from public.debt_partners), 0::bigint, 'anon không đọc được đối tác');

select * from finish();
rollback;
