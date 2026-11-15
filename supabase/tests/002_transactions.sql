-- Spec transactions.md: T1-T10, Q14 (chỉ chặn khi ví thường GIẢM xuống âm), Q21 (lưu nhiều dòng cùng lúc).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;
create function pg_temp.bal(p uuid) returns numeric language sql as
  $$ select balance from public.wallets where id = p $$;
-- Ghi một dòng, trả về id
create function pg_temp.save1(j jsonb) returns uuid language sql as
  $$ select (public.save_transaction(jsonb_build_array(j))->>0)::uuid $$;
create function pg_temp.tx(i uuid) returns public.transactions language sql as
  $$ select * from public.transactions where id = i $$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

-- c1 Cash, c2 Bank (ví thường), c3 Credit (thẻ tín dụng)
insert into public.wallets (id, user_id, name, is_credit_card) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash', false),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'Bank', false),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000000a', 'Credit', true);
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 1000000);

-- ---------- T1: thu, chi, chuyển ví ----------
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

insert into ids values ('income', pg_temp.save1(
  '{"type":"INCOME","amount":500000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","description":"Lương"}'));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1500000::numeric, 'T1: INCOME cộng vào ví');

insert into ids values ('expense', pg_temp.save1(
  '{"type":"EXPENSE","amount":200000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","description":"Ăn"}'));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1300000::numeric, 'T1: EXPENSE trừ khỏi ví');

insert into ids values ('transfer', pg_temp.save1(
  '{"type":"TRANSFER","amount":300000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
    "to_wallet_id":"00000000-0000-0000-0000-0000000000c2"}'));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1000000::numeric, 'T1: TRANSFER trừ ví nguồn');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 300000::numeric, 'T1: TRANSFER cộng ví đích');

-- ---------- T2: sửa số tiền, đổi ví ----------
select public.save_transaction(jsonb_build_array(jsonb_build_object(
  'id', (select id from ids where k = 'expense'), 'type', 'EXPENSE', 'amount', 250000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'description', 'Ăn')));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 950000::numeric, 'T2: sửa số tiền chỉ đổi đúng phần chênh lệch');

select public.save_transaction(jsonb_build_array(jsonb_build_object(
  'id', (select id from ids where k = 'expense'), 'type', 'EXPENSE', 'amount', 250000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c2', 'description', 'Ăn')));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1200000::numeric, 'T2: đổi ví: ví cũ được hoàn tiền');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 50000::numeric, 'T2: đổi ví: ví mới bị trừ');

-- ---------- T3: xóa ----------
select public.delete_transaction((select id from ids where k = 'expense'));
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 300000::numeric, 'T3: xóa giao dịch hoàn đúng số dư');

-- ---------- T4: ví thường xuống âm thì bị từ chối, không có gì thay đổi ----------
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":5000000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'T4: chi quá số dư ví thường bị từ chối');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1200000::numeric, 'T4: số dư không đổi sau khi bị từ chối');
select is((select count(*) from public.transactions where amount = 5000000), 0::bigint, 'T4: không có dòng nào được ghi');
select throws_ok(
  $$ select public.save_transaction('[{"type":"TRANSFER","amount":5000000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
       "to_wallet_id":"00000000-0000-0000-0000-0000000000c2"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'T4: chuyển quá số dư bị từ chối');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 300000::numeric, 'T4: ví đích không nhận tiền khi chuyển bị từ chối');

-- ---------- T5: thẻ tín dụng được âm ----------
select pg_temp.save1('{"type":"EXPENSE","amount":500000,"wallet_id":"00000000-0000-0000-0000-0000000000c3"}');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c3'), -500000::numeric, 'T5: thẻ tín dụng được âm');

-- ---------- T6: sửa giao dịch cũ làm ví âm thì bị từ chối ----------
select throws_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"TRANSFER","amount":1600000,
            "wallet_id":"00000000-0000-0000-0000-0000000000c1","to_wallet_id":"00000000-0000-0000-0000-0000000000c2"}]') $$,
         (select id from ids where k = 'transfer')),
  'P0001', 'INSUFFICIENT_BALANCE', 'T6: sửa chuyển ví cũ làm ví nguồn âm bị từ chối');
select is((pg_temp.tx((select id from ids where k = 'transfer'))).amount, 300000::numeric, 'T6: giao dịch cũ giữ nguyên');

-- ---------- T7: giao dịch đồng bộ ngân hàng được âm (ghi bằng service role) ----------
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.transactions (user_id, wallet_id, amount, type, status, source) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 1000000, 'EXPENSE', 'COMPLETED', 'notification');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), -700000::numeric, 'T7: source = notification được phép làm ví thường âm');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

-- ---------- Q14: ví đang âm vẫn nhận tiền vào, nhưng không chi thêm được ----------
select lives_ok(
  $$ select public.save_transaction('[{"type":"INCOME","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c2"}]') $$,
  'Q14: ví thường đang âm vẫn nhận được tiền vào');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), -600000::numeric, 'Q14: số dư sau khi nhận tiền');
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c2"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'Q14: ví đang âm không chi thêm được');
select throws_ok(
  format($$ select public.delete_transaction('%s') $$, (select id from ids where k = 'transfer')),
  'P0001', 'INSUFFICIENT_BALANCE', 'Xóa chuyển ví làm ví đích (đang âm) giảm thêm thì bị từ chối');

-- ---------- T8: tạo đối tác mới cùng giao dịch, thành công cả hai hoặc thất bại cả hai ----------
select throws_ok(
  $$ select public.save_transaction('[{"type":"DEBT_LENT","amount":99000000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
       "new_partner_name":"Lan"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'T8: cho vay quá số dư (kèm đối tác mới) bị từ chối');
select is((select count(*) from public.debt_partners where name = 'Lan'), 0::bigint, 'T8: thất bại thì đối tác mới cũng không được tạo');
select lives_ok(
  $$ select public.save_transaction('[{"type":"DEBT_LENT","amount":100000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
       "new_partner_name":"Lan"}]') $$,
  'T8: cho vay đối tác mới thành công');
select is((select count(*) from public.debt_partners where name = 'Lan'), 1::bigint, 'T8: đối tác mới được tạo');
select lives_ok(
  $$ select public.save_transaction('[{"type":"DEBT_LENT","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
       "new_partner_name":"  lan "}]') $$,
  'Tên đối tác trùng (khác hoa thường, khoảng trắng) thì dùng lại đối tác cũ');
select is((select count(*) from public.debt_partners where lower(btrim(name)) = 'lan'), 1::bigint, 'Không tạo đối tác trùng tên');

-- ---------- Q21: nhiều dòng trong một lần lưu ("nợ Bảo 30k tiền bánh mì") ----------
select is(jsonb_array_length(public.save_transaction(
  '[{"type":"EXPENSE","amount":30000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","description":"Bánh mì"},
    {"type":"DEBT_BORROWED","amount":30000,"wallet_id":"00000000-0000-0000-0000-0000000000c1","new_partner_name":"Bảo"}]')),
  2, 'Q21: lưu 2 dòng trong một lần gọi');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1099000::numeric, 'Q21: chi 30k + đi vay 30k: số dư ví không đổi');
select throws_ok(
  $$ select public.save_transaction(
     '[{"type":"EXPENSE","amount":10000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"},
       {"type":"EXPENSE","amount":99000000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INSUFFICIENT_BALANCE', 'Nhiều dòng: một dòng lỗi thì cả lần lưu thất bại');
select is(pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 1099000::numeric, 'Nhiều dòng: dòng hợp lệ cũng không được ghi khi lần lưu thất bại');

-- ---------- Kiểm tra đầu vào ----------
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":0,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_AMOUNT', 'Số tiền 0 bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"EXPENSE","amount":-5,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_AMOUNT', 'Số tiền âm bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"TRANSFER","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1",
       "to_wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_TRANSFER', 'Chuyển ví cho chính nó bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"TRANSFER","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_TRANSFER', 'Chuyển ví thiếu ví đích bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[]') $$, 'P0001', 'INVALID_PAYLOAD', 'Danh sách rỗng bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"ADJUSTMENT","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'INVALID_ADJUSTMENT', 'ADJUSTMENT phải có chiều (chỉ tạo qua adjust_wallet_balance)');
select throws_ok(
  $$ select public.delete_transaction('00000000-0000-0000-0000-000000009999') $$,
  'P0001', 'TRANSACTION_NOT_FOUND', 'Xóa giao dịch không tồn tại báo lỗi rõ ràng');

-- ---------- T9: "số dư sau giao dịch" khớp số dư thật; N1: số dư = tổng ảnh hưởng các giao dịch ----------
create function pg_temp.effect_sum(p uuid) returns numeric language sql as $$
  select coalesce(sum(case when wallet_id = p then public.tx_effect(type, amount, direction) else 0 end
                    + case when type = 'TRANSFER' and to_wallet_id = p then amount else 0 end), 0)
  from public.transactions where wallet_id = p or to_wallet_id = p $$;
create function pg_temp.latest_after(p uuid) returns numeric language sql as $$
  select case when wallet_id = p then wallet_balance_after else to_wallet_balance_after end
  from public.transactions where wallet_id = p or (type = 'TRANSFER' and to_wallet_id = p)
  order by created_at desc, id desc limit 1 $$;
create function pg_temp.first_before(p uuid) returns numeric language sql as $$
  select case when wallet_id = p then wallet_balance_after - public.tx_effect(type, amount, direction)
              else to_wallet_balance_after - amount end
  from public.transactions where wallet_id = p or (type = 'TRANSFER' and to_wallet_id = p)
  order by created_at, id limit 1 $$;

select is(pg_temp.effect_sum('00000000-0000-0000-0000-0000000000c1'), pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 'N1: số dư Cash = tổng giao dịch');
select is(pg_temp.effect_sum('00000000-0000-0000-0000-0000000000c2'), pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 'N1: số dư Bank = tổng giao dịch');
select is(pg_temp.effect_sum('00000000-0000-0000-0000-0000000000c3'), pg_temp.bal('00000000-0000-0000-0000-0000000000c3'), 'N1: số dư Credit = tổng giao dịch');
select is(pg_temp.latest_after('00000000-0000-0000-0000-0000000000c1'), pg_temp.bal('00000000-0000-0000-0000-0000000000c1'), 'T9: số dư sau giao dịch mới nhất = số dư ví (Cash)');
select is(pg_temp.latest_after('00000000-0000-0000-0000-0000000000c2'), pg_temp.bal('00000000-0000-0000-0000-0000000000c2'), 'T9: số dư sau giao dịch mới nhất = số dư ví (Bank, có ví đích)');
select is(pg_temp.first_before('00000000-0000-0000-0000-0000000000c1'), 0::numeric, 'T9: lịch sử Cash bắt đầu từ 0');
select is(pg_temp.first_before('00000000-0000-0000-0000-0000000000c2'), 0::numeric, 'T9: lịch sử Bank bắt đầu từ 0');

select * from finish();
rollback;
