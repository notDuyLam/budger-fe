-- Đồng bộ ngân hàng S2: save_synced_transaction (N4, N5, Q28, Q33), quyền gọi, BUG-033/038.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
insert into public.wallets (id, user_id, name, balance) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'VCB', 100000),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'MoMo', 0);
insert into public.wallets (id, user_id, name, is_credit_card) values
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000000a', 'HSBC', true);
insert into public.categories (id, user_id, name, type) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Lương', 'INCOME');
insert into public.parser_templates (id, user_id, app, template, type, wallet_id) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'VCB', '{amount}', 'expense', '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000000a', 'MoMo', '{amount}', 'income', '00000000-0000-0000-0000-0000000000c2'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-00000000000a', 'HSBC', '{amount}', 'expense', '00000000-0000-0000-0000-0000000000c3'),
  ('00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-00000000000a', 'X', '{amount}', 'expense', null);

create function pg_temp.raw(p_id int, p_app text, p_text text) returns uuid language sql as $$
  insert into public.raw_notifications (id, user_id, app, text, text_hash)
  values (('00000000-0000-0000-0000-0000000001' || lpad(p_id::text, 2, '0'))::uuid,
          '00000000-0000-0000-0000-00000000000a', p_app, p_text, md5(p_text))
  returning id $$;
create function pg_temp.save(p_raw uuid, p_tpl text, p_amount numeric, p_ref text default null, p_bal numeric default null)
  returns text language sql as $$
  select public.save_synced_transaction(p_raw, ('00000000-0000-0000-0000-0000000000' || p_tpl)::uuid, p_amount, 'test', p_ref, p_bal) $$;
create function pg_temp.bal(p_w text) returns numeric language sql as
  $$ select balance from public.wallets where id = ('00000000-0000-0000-0000-0000000000' || p_w)::uuid $$;

-- Quyền: người dùng thường không gọi được hàm ghi tiền.
select ok(not has_function_privilege('authenticated', 'public.save_synced_transaction(uuid,uuid,numeric,text,text,numeric)', 'execute'),
  'authenticated không gọi được save_synced_transaction');
select ok(has_function_privilege('service_role', 'public.save_synced_transaction(uuid,uuid,numeric,text,text,numeric)', 'execute'),
  'service_role gọi được');

-- Chạy như edge function (service role).
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

select is(pg_temp.save(pg_temp.raw(1, 'VCB', 'chi 20k ref R1'), 'e1', 20000, 'R1', 80000), 'created', 'N3: tạo giao dịch');
select is(pg_temp.bal('c1'), 80000::numeric, 'N3: ví VCB giảm đúng 20.000');
select is((select balance_diff from public.raw_notifications where text = 'chi 20k ref R1'), 0::numeric, 'Q33: khớp số dư ngân hàng, lệch 0');
select is(pg_temp.save(pg_temp.raw(2, 'VCB', 'chi 20k ref R1 (gửi lại)'), 'e1', 20000, 'R1'), 'duplicate', 'N4: cùng mã GD là trùng');
select is(pg_temp.save(pg_temp.raw(3, 'VCB', 'chi 20k ref R1'), 'e1', 20000, null), 'duplicate', 'N4: cùng nguyên văn trong 10 phút là trùng');
select is(pg_temp.save(pg_temp.raw(11, 'VCB', 'chi 20k ref R1'), 'e1', 20000, 'R1-NEW'), 'duplicate',
  'Review S2 #1: cùng nguyên văn là trùng dù mẫu mới tách được mã GD khác');
select is(pg_temp.bal('c1'), 80000::numeric, 'N4: số dư không đổi khi trùng');
select is(pg_temp.save('00000000-0000-0000-0000-000000000101', 'e1', 20000, 'R1'), 'created', 'Gọi lại cùng thông báo: không làm lại');

-- N5: dòng tự ghi được khớp, không tạo mới (dữ liệu tự ghi chèn bằng quyền hệ thống, source mặc định manual).
reset role;
insert into public.transactions (id, user_id, wallet_id, amount, type, status, description)
values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 15000, 'EXPENSE', 'COMPLETED', 'tự ghi');
set local role service_role;
select is(pg_temp.save(pg_temp.raw(4, 'VCB', 'chi 15k'), 'e1', 15000), 'matched', 'N5: khớp giao dịch tự ghi');
select is(pg_temp.bal('c1'), 65000::numeric, 'N5: chỉ trừ một lần');
select isnt((select bank_matched_at from public.transactions where id = '00000000-0000-0000-0000-0000000000f1'), null, 'N5: gắn bank_matched_at');
select is(pg_temp.save(pg_temp.raw(5, 'VCB', 'chi 15k lần 2'), 'e1', 15000), 'created', 'N5: dòng tự ghi chỉ khớp một lần');

-- Chuyển ví tự ghi VCB → MoMo: hai phía đều khớp.
reset role;
insert into public.transactions (id, user_id, wallet_id, to_wallet_id, amount, type, status, description)
values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000c2', 5000, 'TRANSFER', 'COMPLETED', 'nạp MoMo');
set local role service_role;
select is(pg_temp.save(pg_temp.raw(6, 'VCB', 'chi 5k'), 'e1', 5000), 'matched', 'Chuyển ví: phía VCB khớp');
select is(pg_temp.save(pg_temp.raw(7, 'MoMo', 'nhận 5k'), 'e2', 5000), 'matched', 'Chuyển ví: phía MoMo khớp');
select is(pg_temp.bal('c2'), 5000::numeric, 'Chuyển ví: MoMo chỉ cộng một lần');

-- Q28, số tiền lạ, thẻ tín dụng.
select is(pg_temp.save(pg_temp.raw(8, 'X', 'chi 1k'), 'e4', 1000), 'unparsed', 'Q28: mẫu chưa gắn ví thì không ghi');
select is(pg_temp.save(pg_temp.raw(9, 'VCB', 'chi 1.5'), 'e1', 1.5), 'unparsed', 'Số tiền lẻ thì không ghi');
select is(pg_temp.save(pg_temp.raw(10, 'HSBC', 'quẹt 9k'), 'e3', 9000, null, 9000), 'created', 'Thẻ tín dụng: ghi chi');
select is((select bank_balance from public.raw_notifications where text = 'quẹt 9k'), -9000::numeric, 'Thẻ tín dụng: dư nợ 9.000 thành số dư −9.000');
select is((select balance_diff from public.raw_notifications where text = 'quẹt 9k'), 0::numeric, 'Thẻ tín dụng: khớp ngân hàng');

-- BUG-033: người dùng không xóa được thông báo đã ghi tiền; BUG-038: danh mục khác loại bị chặn.
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;
delete from public.raw_notifications;
select is((select count(*) from public.raw_notifications where status in ('created', 'matched')), 6::bigint,
  'BUG-033: dòng đã ghi tiền không xóa được');
select throws_ok($$ insert into public.parser_templates (app, template, type, wallet_id, category_id)
  values ('VCB', '{amount}', 'expense', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1') $$,
  'P0001', 'CATEGORY_TYPE_MISMATCH', 'BUG-038: mẫu chi không gắn được danh mục thu');

select * from finish();
rollback;
