-- Spec debts.md: D1-D7, D6b. Hướng tiền lưu cố định (Q4), trả từng phần, chia vào nhiều khoản (Q11), được trả dư (Q10).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

create function pg_temp.login(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true) $$;
create function pg_temp.cash() returns numeric language sql as
  $$ select balance from public.wallets where id = '00000000-0000-0000-0000-0000000000c1' $$;
create function pg_temp.save1(j jsonb) returns uuid language sql as
  $$ select (public.save_transaction(jsonb_build_array(j))->>0)::uuid $$;
create function pg_temp.status(i uuid) returns text language sql as
  $$ select status from public.transactions where id = i $$;
-- Tạo khoản nợ, trả về id
create function pg_temp.debt(t text, amt numeric, partner uuid) returns uuid language sql as $$
  select pg_temp.save1(jsonb_build_object('type', t, 'amount', amt, 'wallet_id', '00000000-0000-0000-0000-0000000000c1',
                                          'debt_partner_id', partner)) $$;
-- Trả nợ (có chia), trả về mảng id
create function pg_temp.repay(debt uuid, amt numeric) returns jsonb language sql as $$
  select public.save_transaction(jsonb_build_array(jsonb_build_object('type', 'DEBT_REPAYMENT', 'amount', amt,
    'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'repays_transaction_id', debt))) $$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

insert into public.wallets (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Cash');
select public.adjust_wallet_balance('00000000-0000-0000-0000-0000000000c1', 1000000);
insert into public.debt_partners (id, user_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Huy'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000a', 'Nam'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-00000000000a', 'Lan'),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-00000000000a', 'Minh');

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

-- ---------- D1: cho vay 100k, nhận trả 30k ----------
insert into ids values ('huy', pg_temp.debt('DEBT_LENT', 100000, '00000000-0000-0000-0000-0000000000d1'));
select is(pg_temp.cash(), 900000::numeric, 'Cho vay 100k: ví −100k');
select is(pg_temp.status((select id from ids where k = 'huy')), 'PENDING', 'Khoản nợ mới là PENDING');

insert into ids values ('huy_r30', (pg_temp.repay((select id from ids where k = 'huy'), 30000)->>0)::uuid);
select is(pg_temp.cash(), 930000::numeric, 'D1: nhận trả 30k: ví +30k');
select is(public.debt_paid((select id from ids where k = 'huy')), 30000::numeric, 'D1: đã trả 30k, còn nợ 70k');
select is(pg_temp.status((select id from ids where k = 'huy')), 'PENDING', 'D1: trả một phần thì vẫn PENDING');
select is((select direction from public.transactions where id = (select id from ids where k = 'huy_r30')), 1::smallint,
  'Lần trả của khoản cho vay lưu direction = +1');
select is((select debt_partner_id from public.transactions where id = (select id from ids where k = 'huy_r30')),
  '00000000-0000-0000-0000-0000000000d1'::uuid, 'Lần trả tự lấy đối tác của khoản gốc');

-- ---------- D2: nhận thêm 70k ----------
insert into ids values ('huy_r70', (pg_temp.repay((select id from ids where k = 'huy'), 70000)->>0)::uuid);
select is(pg_temp.status((select id from ids where k = 'huy')), 'COMPLETED', 'D2: trả đủ thì COMPLETED');
select is(pg_temp.cash(), 1000000::numeric, 'D2: ví +70k');

-- ---------- D3: xóa lần trả 70k ----------
select public.delete_transaction((select id from ids where k = 'huy_r70'));
select is(pg_temp.status((select id from ids where k = 'huy')), 'PENDING', 'D3: xóa lần trả thì về PENDING');
select is(pg_temp.cash(), 930000::numeric, 'D3: ví −70k');

-- ---------- D4: sửa lần trả 30k thành 40k (hồi quy lỗi cũ) ----------
select public.save_transaction(jsonb_build_array(jsonb_build_object(
  'id', (select id from ids where k = 'huy_r30'), 'type', 'DEBT_REPAYMENT', 'amount', 40000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'repays_transaction_id', (select id from ids where k = 'huy'))));
select is(pg_temp.cash(), 940000::numeric, 'D4: sửa lần trả 30k → 40k: ví thêm đúng +10k');
select is(public.debt_paid((select id from ids where k = 'huy')), 40000::numeric, 'D4: đã trả cập nhật thành 40k');

-- ---------- D5: đi vay rồi trả ----------
insert into ids values ('nam', pg_temp.debt('DEBT_BORROWED', 200000, '00000000-0000-0000-0000-0000000000d2'));
select is(pg_temp.cash(), 1140000::numeric, 'Đi vay 200k: ví +200k');
insert into ids values ('nam_r', (pg_temp.repay((select id from ids where k = 'nam'), 200000)->>0)::uuid);
select is(pg_temp.cash(), 940000::numeric, 'D5: trả khoản đi vay: ví giảm');
select is((select direction from public.transactions where id = (select id from ids where k = 'nam_r')), (-1)::smallint,
  'D5: lần trả của khoản đi vay lưu direction = −1');
select is(pg_temp.status((select id from ids where k = 'nam')), 'COMPLETED', 'D5: trả đủ thì COMPLETED');

-- Client cố gửi direction sai: DB vẫn lấy theo khoản gốc
reset role;
update public.transactions set direction = 1 where id = (select id from ids where k = 'nam_r');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select is((select direction from public.transactions where id = (select id from ids where k = 'nam_r')), (-1)::smallint,
  'Ghi đè direction của lần trả bị bỏ qua: DB luôn lấy theo khoản gốc');
select is(pg_temp.cash(), 940000::numeric, 'Ghi đè direction không làm đổi số dư');

-- ---------- D6: hai khoản 100k và 50k, trả 150k ----------
insert into ids values ('lan100', pg_temp.debt('DEBT_LENT', 100000, '00000000-0000-0000-0000-0000000000d3'));
insert into ids values ('lan50', pg_temp.debt('DEBT_LENT', 50000, '00000000-0000-0000-0000-0000000000d3'));
select is(pg_temp.cash(), 790000::numeric, 'Cho Lan vay 100k và 50k');

select results_eq(
  format($$ select amount from public.plan_repayment('%s', 150000) $$, (select id from ids where k = 'lan50')),
  $$ values (50000::numeric), (100000::numeric) $$,
  'Xem trước cách chia: khoản được chọn (50k) trước, rồi khoản còn lại (100k)');
select is(jsonb_array_length(pg_temp.repay((select id from ids where k = 'lan50'), 150000)), 2,
  'D6: trả 150k tạo 2 dòng trả');
select is(pg_temp.status((select id from ids where k = 'lan100')), 'COMPLETED', 'D6: khoản 100k Paid');
select is(pg_temp.status((select id from ids where k = 'lan50')), 'COMPLETED', 'D6: khoản 50k Paid');
select is(pg_temp.cash(), 940000::numeric, 'D6: ví +150k');

-- ---------- D6b: một khoản 100k, trả 120k ----------
insert into ids values ('minh', pg_temp.debt('DEBT_LENT', 100000, '00000000-0000-0000-0000-0000000000d4'));
select is(jsonb_array_length(pg_temp.repay((select id from ids where k = 'minh'), 120000)), 1, 'D6b: trả dư vẫn là 1 dòng');
select is(pg_temp.status((select id from ids where k = 'minh')), 'COMPLETED', 'D6b: khoản nợ Paid');
select is(public.debt_paid((select id from ids where k = 'minh')) - 100000, 20000::numeric, 'D6b: trả dư 20k');
select is(pg_temp.cash(), 960000::numeric, 'D6b: ví +120k (toàn bộ số tiền thực trả)');

-- ---------- D7: xóa khoản nợ đã có lần trả ----------
select throws_ok(
  format($$ select public.delete_transaction('%s') $$, (select id from ids where k = 'huy')),
  'P0001', 'DEBT_HAS_REPAYMENTS', 'D7: xóa khoản nợ đã có lần trả bị từ chối');
select is((select count(*) from public.transactions where id = (select id from ids where k = 'huy')), 1::bigint,
  'D7: khoản nợ vẫn còn');

-- ---------- Ràng buộc khác (debts.md, DECISIONS 2026-11-15) ----------
select throws_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"DEBT_LENT","amount":30000,
            "wallet_id":"00000000-0000-0000-0000-0000000000c1","debt_partner_id":"00000000-0000-0000-0000-0000000000d1"}]') $$,
         (select id from ids where k = 'huy')),
  'P0001', 'DEBT_AMOUNT_BELOW_PAID', 'Sửa số gốc xuống thấp hơn số đã trả (40k) bị từ chối');
select throws_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"DEBT_BORROWED","amount":100000,
            "wallet_id":"00000000-0000-0000-0000-0000000000c1","debt_partner_id":"00000000-0000-0000-0000-0000000000d1"}]') $$,
         (select id from ids where k = 'huy')),
  'P0001', 'DEBT_LOCKED', 'Đổi loại của khoản nợ đã có lần trả bị từ chối');
select throws_ok(
  format($$ select public.save_transaction('[{"id":"%s","type":"DEBT_LENT","amount":100000,
            "wallet_id":"00000000-0000-0000-0000-0000000000c1","debt_partner_id":"00000000-0000-0000-0000-0000000000d2"}]') $$,
         (select id from ids where k = 'huy')),
  'P0001', 'DEBT_LOCKED', 'Đổi đối tác của khoản nợ đã có lần trả bị từ chối');

-- Tăng số gốc của khoản đã Paid thì về PENDING
select public.save_transaction(jsonb_build_array(jsonb_build_object(
  'id', (select id from ids where k = 'nam'), 'type', 'DEBT_BORROWED', 'amount', 250000,
  'wallet_id', '00000000-0000-0000-0000-0000000000c1', 'debt_partner_id', '00000000-0000-0000-0000-0000000000d2')));
select is(pg_temp.status((select id from ids where k = 'nam')), 'PENDING', 'Tăng số gốc khoản đã trả đủ: về PENDING');
select is(pg_temp.cash(), 1010000::numeric, 'Tăng số gốc khoản đi vay 50k: ví +50k');

-- Không giả mạo được trạng thái
update public.transactions set status = 'COMPLETED' where id = (select id from ids where k = 'huy');
select is(pg_temp.status((select id from ids where k = 'huy')), 'PENDING', 'Client không tự đặt được trạng thái Paid');

select throws_ok(
  $$ select public.save_transaction('[{"type":"DEBT_REPAYMENT","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'REPAYMENT_TARGET_INVALID', 'Lần trả không chỉ rõ khoản nợ bị từ chối (không có khoản trả mồ côi)');
select throws_ok(
  format($$ select public.save_transaction('[{"type":"DEBT_REPAYMENT","amount":1000,"split":false,
            "wallet_id":"00000000-0000-0000-0000-0000000000c1","repays_transaction_id":"%s"}]') $$, (select id from ids where k = 'huy_r30')),
  'P0001', 'REPAYMENT_TARGET_INVALID', 'Lần trả trỏ tới một giao dịch không phải khoản nợ bị từ chối');
select throws_ok(
  $$ select public.save_transaction('[{"type":"DEBT_LENT","amount":1000,"wallet_id":"00000000-0000-0000-0000-0000000000c1"}]') $$,
  'P0001', 'PARTNER_REQUIRED', 'Khoản nợ phải có đối tác');

select * from finish();
rollback;
