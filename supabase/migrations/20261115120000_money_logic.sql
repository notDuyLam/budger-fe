-- =========================================================================================
-- M2: LOGIC TIỀN TRONG DB (ARCHITECTURE 2.2, Q3, Q4, Q5, Q11, Q14, Q21)
--
-- Nguyên tắc:
--   N1  Mọi thay đổi số dư ví đều đi qua một dòng trong `transactions`.
--   N2  Ảnh hưởng của một dòng lên số dư chỉ phụ thuộc vào chính dòng đó (loại, số tiền, direction).
--   N3  Thao tác nhiều bước chạy trong một hàm DB duy nhất (save_transaction, delete_transaction,
--       adjust_wallet_balance, create_wallet).
--
-- Mã lỗi (RAISE EXCEPTION, SQLSTATE P0001, message = mã, detail = JSON cho giao diện):
--   NOT_AUTHENTICATED, INVALID_AMOUNT, INSUFFICIENT_BALANCE, WALLET_NOT_OWNED, INVALID_TRANSFER,
--   CATEGORY_NOT_OWNED, PARTNER_NOT_OWNED, PARTNER_REQUIRED, REPAYMENT_TARGET_INVALID,
--   DEBT_HAS_REPAYMENTS, DEBT_AMOUNT_BELOW_PAID, DEBT_LOCKED, INVALID_ADJUSTMENT,
--   CREDIT_FLAG_NEGATIVE, SOURCE_NOT_ALLOWED, TRANSACTION_NOT_FOUND, WALLET_NOT_FOUND, INVALID_PAYLOAD
-- =========================================================================================

-- ---------- 1. Gỡ trigger và hàm cũ (đoán hướng tiền) ----------
DROP TRIGGER IF EXISTS on_transaction_changed ON public.transactions;
DROP TRIGGER IF EXISTS on_repayment_reversal ON public.transactions;
DROP FUNCTION IF EXISTS public.handle_transaction_changes_after();
DROP FUNCTION IF EXISTS public.handle_transaction_changes();
DROP FUNCTION IF EXISTS public.handle_debt_repayment_reversal();
DROP FUNCTION IF EXISTS public.recalculate_wallet_balances(UUID);
DROP FUNCTION IF EXISTS public.get_transaction_delta(TEXT, NUMERIC, UUID);

-- ---------- 2. Cột và ràng buộc mới ----------
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS direction SMALLINT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS repays_transaction_id UUID
  REFERENCES public.transactions(id);
CREATE INDEX IF NOT EXISTS idx_transactions_repays ON public.transactions(repays_transaction_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_wallet ON public.transactions(to_wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_partner ON public.transactions(debt_partner_id);
UPDATE public.transactions SET source = 'manual' WHERE source IS NULL;

-- Thứ tự lịch sử dựa vào created_at. now() trả cùng một giá trị cho mọi dòng trong một transaction
-- (ví dụ 2 dòng của Q21, các dòng chia khoản trả của Q11), làm thứ tự giữa chúng phụ thuộc id ngẫu nhiên.
-- clock_timestamp() lấy thời điểm thật của từng lần ghi, nên các dòng giữ đúng thứ tự được ghi.
ALTER TABLE public.transactions ALTER COLUMN created_at SET DEFAULT clock_timestamp();

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_type_check
  CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER', 'DEBT_LENT', 'DEBT_BORROWED', 'DEBT_REPAYMENT', 'ADJUSTMENT'));

-- amount > 0: kiểm trong trigger tx_before_write (INVALID_AMOUNT) cho mọi dòng ghi mới và mọi lần đổi số tiền.
-- Không dùng CHECK NOT VALID: nó vẫn kiểm lại mọi dòng bị UPDATE (kể cả khi chỉ tính lại "số dư sau giao dịch"),
-- nên migration sẽ lỗi vì dòng 0đ cũ trên production (phát hiện bởi test 005). CHECK cũ (amount >= 0) vẫn giữ.

-- direction: bắt buộc với DEBT_REPAYMENT và ADJUSTMENT, để trống với loại khác. VALIDATE sau khi chuyển dữ liệu.
ALTER TABLE public.transactions ADD CONSTRAINT transactions_direction_check
  CHECK (direction IN (-1, 1) AND type IN ('DEBT_REPAYMENT', 'ADJUSTMENT')
         OR direction IS NULL AND type NOT IN ('DEBT_REPAYMENT', 'ADJUSTMENT')) NOT VALID;

-- "Lần trả mới phải trỏ tới khoản nợ gốc" được kiểm trong trigger tx_before_write (REPAYMENT_TARGET_INVALID),
-- KHÔNG dùng CHECK: CHECK kể cả NOT VALID vẫn kiểm lại mọi dòng bị UPDATE, nên migration (gán direction cho
-- 16 khoản trả mồ côi trên production) và việc sửa mô tả của các dòng cũ đó sẽ lỗi (phát hiện bởi test 005).

-- ---------- 3. Ảnh hưởng lên số dư: chỉ dựa vào chính dòng (N2) ----------
CREATE OR REPLACE FUNCTION public.tx_effect(p_type TEXT, p_amount NUMERIC, p_direction SMALLINT)
RETURNS NUMERIC
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_type IN ('INCOME', 'DEBT_BORROWED') THEN p_amount
    WHEN p_type IN ('EXPENSE', 'DEBT_LENT', 'TRANSFER') THEN -p_amount
    WHEN p_type IN ('DEBT_REPAYMENT', 'ADJUSTMENT') THEN COALESCE(p_direction, 0) * p_amount
    ELSE 0
  END
$$;

-- User còn tồn tại không. Khi xóa tài khoản (cascade từ auth.users), các kiểm tra nghiệp vụ được bỏ qua.
CREATE OR REPLACE FUNCTION public._user_exists(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id)
$$;

-- Tổng đã trả của một khoản nợ. Chạy với quyền người gọi (RLS áp dụng khi client gọi trực tiếp).
CREATE OR REPLACE FUNCTION public.debt_paid(p_debt_id UUID)
RETURNS NUMERIC
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT COALESCE(SUM(amount), 0) FROM public.transactions
  WHERE repays_transaction_id = p_debt_id AND type = 'DEBT_REPAYMENT'
$$;

-- Tính lại "số dư sau giao dịch" của một ví bằng một câu UPDATE (thay vòng lặp cũ).
-- Số dư sau giao dịch X = số dư hiện tại − tổng ảnh hưởng của các giao dịch sau X (theo created_at, id).
CREATE OR REPLACE FUNCTION public.recalc_wallet_history(p_wallet_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC;
BEGIN
  SELECT balance INTO v_balance FROM public.wallets WHERE id = p_wallet_id;
  IF NOT FOUND THEN RETURN; END IF;

  WITH eff AS (
    SELECT t.id, t.created_at,
      (CASE WHEN t.wallet_id = p_wallet_id THEN public.tx_effect(t.type, t.amount, t.direction) ELSE 0 END
       + CASE WHEN t.type = 'TRANSFER' AND t.to_wallet_id = p_wallet_id THEN t.amount ELSE 0 END) AS d
    FROM public.transactions t
    WHERE t.wallet_id = p_wallet_id OR (t.type = 'TRANSFER' AND t.to_wallet_id = p_wallet_id)
  ), run AS (
    SELECT id, v_balance - COALESCE(SUM(d) OVER (ORDER BY created_at DESC, id DESC
                                  ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS after
    FROM eff
  )
  UPDATE public.transactions t SET
    wallet_balance_after = CASE WHEN t.wallet_id = p_wallet_id THEN r.after ELSE t.wallet_balance_after END,
    to_wallet_balance_after = CASE WHEN t.type = 'TRANSFER' AND t.to_wallet_id = p_wallet_id
                                   THEN r.after ELSE t.to_wallet_balance_after END
  FROM run r
  WHERE r.id = t.id
    -- Chỉ ghi các dòng thật sự đổi (review M2 #10)
    AND ((t.wallet_id = p_wallet_id AND t.wallet_balance_after IS DISTINCT FROM r.after)
      OR (t.type = 'TRANSFER' AND t.to_wallet_id = p_wallet_id AND t.to_wallet_balance_after IS DISTINCT FROM r.after));
END;
$$;

-- ---------- 4. Trigger kiểm tra và chuẩn hóa dòng (BEFORE) ----------
CREATE OR REPLACE FUNCTION public.tx_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_debt public.transactions%ROWTYPE;
  v_paid NUMERIC;
BEGIN
  IF NEW.source IS NULL THEN NEW.source := 'manual'; END IF;

  -- Người dùng thường không được tự gắn nhãn "đồng bộ ngân hàng" (nhãn này được miễn kiểm tra số dư âm).
  IF NEW.source = 'notification' AND COALESCE(auth.role(), '') IN ('authenticated', 'anon')
     AND (TG_OP = 'INSERT' OR OLD.source IS DISTINCT FROM 'notification') THEN
    RAISE EXCEPTION 'SOURCE_NOT_ALLOWED';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'INVALID_PAYLOAD' USING DETAIL = '{"field":"user_id"}';
  END IF;

  -- Đang xóa user (cascade từ auth.users): bỏ qua kiểm tra nghiệp vụ để việc xóa tài khoản không bị chặn (review M2 #5).
  IF TG_OP = 'UPDATE' AND NOT public._user_exists(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  -- Số tiền: số nguyên VND > 0, không NaN (review M2 #6). Chỉ kiểm khi tạo mới hoặc đổi số tiền,
  -- để dòng 0đ cũ (dữ liệu test) không chặn các thao tác khác như xóa danh mục (review M2 #11).
  IF TG_OP = 'INSERT' OR NEW.amount IS DISTINCT FROM OLD.amount THEN
    IF NEW.amount IS NULL OR NEW.amount = 'NaN'::NUMERIC OR NEW.amount <= 0 OR NEW.amount <> trunc(NEW.amount) THEN
      RAISE EXCEPTION 'INVALID_AMOUNT' USING DETAIL = json_build_object('amount', NEW.amount::text)::text;
    END IF;
  END IF;

  -- Khoản nợ đã có lần trả: không đổi loại (sang BẤT KỲ loại nào) hoặc đối tác (review M2 #2).
  IF TG_OP = 'UPDATE' AND OLD.type IN ('DEBT_LENT', 'DEBT_BORROWED')
     AND (NEW.type <> OLD.type OR NEW.debt_partner_id IS DISTINCT FROM OLD.debt_partner_id) THEN
    v_paid := public.debt_paid(OLD.id);
    IF v_paid > 0 THEN
      RAISE EXCEPTION 'DEBT_LOCKED' USING DETAIL = json_build_object('paid', v_paid)::text;
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.wallets WHERE id = NEW.wallet_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'WALLET_NOT_OWNED' USING DETAIL = json_build_object('wallet_id', NEW.wallet_id)::text;
  END IF;

  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.categories WHERE id = NEW.category_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'CATEGORY_NOT_OWNED';
  END IF;

  IF NEW.debt_partner_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.debt_partners WHERE id = NEW.debt_partner_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'PARTNER_NOT_OWNED';
  END IF;

  -- Ví đích chỉ có nghĩa với TRANSFER.
  IF NEW.type = 'TRANSFER' THEN
    IF NEW.to_wallet_id IS NULL THEN
      -- Ngoại lệ: ví đích vừa bị xóa (FK ON DELETE SET NULL) thì giữ nguyên dòng chuyển.
      IF NOT (TG_OP = 'UPDATE' AND OLD.to_wallet_id IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM public.wallets WHERE id = OLD.to_wallet_id)) THEN
        RAISE EXCEPTION 'INVALID_TRANSFER' USING DETAIL = '{"reason":"missing_destination"}';
      END IF;
    ELSIF NEW.to_wallet_id = NEW.wallet_id THEN
      RAISE EXCEPTION 'INVALID_TRANSFER' USING DETAIL = '{"reason":"same_wallet"}';
    ELSIF NOT EXISTS (SELECT 1 FROM public.wallets WHERE id = NEW.to_wallet_id AND user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'WALLET_NOT_OWNED' USING DETAIL = json_build_object('wallet_id', NEW.to_wallet_id)::text;
    END IF;
  ELSE
    NEW.to_wallet_id := NULL;
  END IF;

  IF NEW.type IN ('DEBT_LENT', 'DEBT_BORROWED') THEN
    NEW.direction := NULL;
    NEW.repays_transaction_id := NULL;
    -- Chỉ bắt buộc khi tạo mới hoặc đổi đối tác/loại: khoản nợ cũ thiếu đối tác vẫn nhận được lần trả (review M2 #11).
    IF NEW.debt_partner_id IS NULL
       AND (TG_OP = 'INSERT' OR OLD.debt_partner_id IS NOT NULL OR NEW.type <> OLD.type) THEN
      RAISE EXCEPTION 'PARTNER_REQUIRED';
    END IF;
    IF TG_OP = 'INSERT' THEN
      NEW.status := 'PENDING';
    ELSE
      v_paid := public.debt_paid(NEW.id);
      IF NEW.amount <> OLD.amount AND NEW.amount < v_paid THEN
        RAISE EXCEPTION 'DEBT_AMOUNT_BELOW_PAID' USING DETAIL = json_build_object('paid', v_paid)::text;
      END IF;
      NEW.status := CASE WHEN v_paid >= NEW.amount THEN 'COMPLETED' ELSE 'PENDING' END;
    END IF;

  ELSIF NEW.type = 'DEBT_REPAYMENT' THEN
    NEW.status := 'COMPLETED';
    NEW.category_id := NULL;
    IF NEW.repays_transaction_id IS NULL THEN
      -- Chỉ dòng cũ chưa liên kết (dữ liệu test, Q18) được giữ nguyên trạng thái này.
      IF NOT (TG_OP = 'UPDATE' AND OLD.repays_transaction_id IS NULL AND OLD.type = 'DEBT_REPAYMENT') THEN
        RAISE EXCEPTION 'REPAYMENT_TARGET_INVALID' USING DETAIL = '{"reason":"missing_debt"}';
      END IF;
      -- Dòng cũ: giữ nguyên chiều đã chuyển từ migration, không cho sửa thẳng (review M2 #8).
      NEW.direction := OLD.direction;
    ELSE
      SELECT * INTO v_debt FROM public.transactions WHERE id = NEW.repays_transaction_id;
      IF NOT FOUND OR v_debt.user_id <> NEW.user_id OR v_debt.type NOT IN ('DEBT_LENT', 'DEBT_BORROWED') THEN
        RAISE EXCEPTION 'REPAYMENT_TARGET_INVALID' USING DETAIL = '{"reason":"not_a_debt"}';
      END IF;
      -- Hướng tiền lấy từ khoản gốc và được LƯU CỐ ĐỊNH trên dòng trả (N2): cho vay → tiền về (+1), đi vay → tiền ra (−1).
      NEW.direction := CASE v_debt.type WHEN 'DEBT_LENT' THEN 1 ELSE -1 END;
      NEW.debt_partner_id := v_debt.debt_partner_id;
    END IF;

  ELSIF NEW.type = 'ADJUSTMENT' THEN
    IF NEW.direction IS NULL OR NEW.direction NOT IN (-1, 1) THEN
      RAISE EXCEPTION 'INVALID_ADJUSTMENT';
    END IF;
    NEW.status := 'COMPLETED';
    NEW.category_id := NULL;
    NEW.debt_partner_id := NULL;
    NEW.repays_transaction_id := NULL;

  ELSE -- INCOME, EXPENSE, TRANSFER
    NEW.direction := NULL;
    NEW.repays_transaction_id := NULL;
    NEW.status := 'COMPLETED';
  END IF;

  IF TG_OP = 'UPDATE' THEN NEW.updated_at := NOW(); END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tx_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public._user_exists(OLD.user_id) THEN RETURN OLD; END IF; -- đang xóa tài khoản (review M2 #5)
  IF OLD.type IN ('DEBT_LENT', 'DEBT_BORROWED') AND EXISTS (
       SELECT 1 FROM public.transactions WHERE repays_transaction_id = OLD.id) THEN
    RAISE EXCEPTION 'DEBT_HAS_REPAYMENTS' USING DETAIL = json_build_object('debt_id', OLD.id)::text;
  END IF;
  RETURN OLD;
END;
$$;

-- ---------- 5. Trigger cập nhật số dư (AFTER) ----------
CREATE OR REPLACE FUNCTION public.tx_after_balance()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_w UUID[] := '{}';
  v_d NUMERIC[] := '{}';
  v_exempt BOOLEAN;
  r RECORD;
  v_new NUMERIC;
  v_cc BOOLEAN;
  v_name TEXT;
BEGIN
  -- Gỡ ảnh hưởng cũ
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_w := v_w || OLD.wallet_id;
    v_d := v_d || -public.tx_effect(OLD.type, OLD.amount, OLD.direction);
    IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
      v_w := v_w || OLD.to_wallet_id;
      v_d := v_d || -OLD.amount;
    END IF;
  END IF;
  -- Áp ảnh hưởng mới
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_w := v_w || NEW.wallet_id;
    v_d := v_d || public.tx_effect(NEW.type, NEW.amount, NEW.direction);
    IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
      v_w := v_w || NEW.to_wallet_id;
      v_d := v_d || NEW.amount;
    END IF;
  END IF;

  -- Miễn kiểm tra số dư âm khi: (a) chính hệ thống đồng bộ ngân hàng ghi dòng notification (người dùng sửa dòng đó thì
  -- vẫn bị kiểm, review M2 #7); (b) đang xóa tài khoản (review M2 #5).
  v_exempt := (CASE WHEN TG_OP = 'DELETE' THEN OLD.source ELSE NEW.source END = 'notification'
               AND COALESCE(auth.role(), '') NOT IN ('authenticated', 'anon'))
              OR (TG_OP = 'DELETE' AND NOT public._user_exists(OLD.user_id));

  -- Khóa ví theo thứ tự id để tránh deadlock khi hai thao tác cùng đụng hai ví.
  FOR r IN
    SELECT w, SUM(d) AS d FROM unnest(v_w, v_d) AS x(w, d) GROUP BY w ORDER BY w
  LOOP
    IF r.d <> 0 THEN
      UPDATE public.wallets SET balance = balance + r.d, updated_at = NOW()
      WHERE id = r.w
      RETURNING balance, COALESCE(is_credit_card, FALSE), name INTO v_new, v_cc, v_name;
      -- Q5 + Q14: chỉ chặn khi thao tác làm ví thường GIẢM tiền và số dư cuối < 0.
      IF FOUND AND r.d < 0 AND NOT v_cc AND v_new < 0 AND NOT v_exempt THEN
        RAISE EXCEPTION 'INSUFFICIENT_BALANCE' USING DETAIL = json_build_object(
          'wallet_id', r.w, 'wallet_name', v_name, 'balance', v_new - r.d, 'change', r.d)::text;
      END IF;
    END IF;
    PERFORM public.recalc_wallet_history(r.w);
  END LOOP;

  RETURN NULL;
END;
$$;

-- ---------- 6. Trigger tính lại trạng thái nợ (AFTER) ----------
CREATE OR REPLACE FUNCTION public.tx_after_debt_status()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids UUID[] := '{}';
  v_id UUID;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.type = 'DEBT_REPAYMENT' AND OLD.repays_transaction_id IS NOT NULL THEN
    v_ids := v_ids || OLD.repays_transaction_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.type = 'DEBT_REPAYMENT' AND NEW.repays_transaction_id IS NOT NULL THEN
    v_ids := v_ids || NEW.repays_transaction_id;
  END IF;

  FOREACH v_id IN ARRAY v_ids LOOP
    UPDATE public.transactions d
    SET status = CASE WHEN public.debt_paid(d.id) >= d.amount THEN 'COMPLETED' ELSE 'PENDING' END
    WHERE d.id = v_id
      AND d.status IS DISTINCT FROM CASE WHEN public.debt_paid(d.id) >= d.amount THEN 'COMPLETED' ELSE 'PENDING' END;
  END LOOP;
  RETURN NULL;
END;
$$;

-- ---------- 7. Gắn trigger ----------
-- "UPDATE OF" theo cột: cập nhật cột số dư lịch sử (wallet_balance_after) không kích hoạt lại các trigger này.
DROP TRIGGER IF EXISTS tx_before_write ON public.transactions;
CREATE TRIGGER tx_before_write
  BEFORE INSERT OR UPDATE OF user_id, wallet_id, to_wallet_id, category_id, debt_partner_id, amount, type,
    status, direction, repays_transaction_id, source, created_at
  ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.tx_before_write();

DROP TRIGGER IF EXISTS tx_before_delete ON public.transactions;
CREATE TRIGGER tx_before_delete
  BEFORE DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.tx_before_delete();

DROP TRIGGER IF EXISTS tx_after_balance ON public.transactions;
CREATE TRIGGER tx_after_balance
  -- repays_transaction_id có trong danh sách vì tx_before_write suy ra direction từ khoản gốc: đổi khoản gốc
  -- có thể đổi chiều tiền (review M2 #1). Postgres không tính cột do trigger BEFORE sửa vào "UPDATE OF".
  AFTER INSERT OR DELETE OR UPDATE OF wallet_id, to_wallet_id, amount, type, direction, repays_transaction_id, source, created_at
  ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.tx_after_balance();

DROP TRIGGER IF EXISTS tx_after_debt_status ON public.transactions;
CREATE TRIGGER tx_after_debt_status
  AFTER INSERT OR DELETE OR UPDATE OF amount, type, repays_transaction_id
  ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.tx_after_debt_status();

-- ---------- 8. Ví: không cho client ghi thẳng số dư; không tắt cờ thẻ tín dụng khi đang âm ----------
CREATE OR REPLACE FUNCTION public.wallet_before_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(OLD.is_credit_card, FALSE) AND NOT COALESCE(NEW.is_credit_card, FALSE) AND NEW.balance < 0 THEN
    RAISE EXCEPTION 'CREDIT_FLAG_NEGATIVE' USING DETAIL = json_build_object('balance', NEW.balance)::text;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wallet_before_update ON public.wallets;
CREATE TRIGGER wallet_before_update
  BEFORE UPDATE OF is_credit_card ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.wallet_before_update();

REVOKE INSERT, UPDATE ON public.wallets FROM authenticated, anon;
GRANT INSERT (id, user_id, name, color, icon, is_credit_card, is_hidden, is_balance_masked) ON public.wallets TO authenticated;
GRANT UPDATE (name, color, icon, is_credit_card, is_hidden, is_balance_masked, updated_at) ON public.wallets TO authenticated;

-- ---------- 9. Chia một lần trả vào các khoản nợ (Q11, được trả dư Q10) ----------
-- Khoản được chọn trước, rồi các khoản CÙNG CHIỀU còn nợ của cùng đối tác, từ cũ đến mới.
-- Phần dư sau khi trả hết gắn vào khoản cuối cùng trong danh sách.
-- Đọc dữ liệu với quyền người gọi (RLS áp dụng), nên cũng dùng được để xem trước trên thẻ xác nhận.
CREATE OR REPLACE FUNCTION public.plan_repayment(p_debt_id UUID, p_amount NUMERIC)
RETURNS TABLE (debt_id UUID, amount NUMERIC)
LANGUAGE plpgsql STABLE
SET search_path = public
AS $$
DECLARE
  v_first public.transactions%ROWTYPE;
  v_left NUMERIC := p_amount;
  v_ids UUID[] := '{}';
  v_amts NUMERIC[] := '{}';
  v_last UUID;
  v_take NUMERIC;
  r RECORD;
  i INT;
BEGIN
  IF p_amount IS NULL OR p_amount = 'NaN'::NUMERIC OR p_amount <= 0 OR p_amount <> trunc(p_amount) THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;
  SELECT * INTO v_first FROM public.transactions t WHERE t.id = p_debt_id;
  IF NOT FOUND OR v_first.type NOT IN ('DEBT_LENT', 'DEBT_BORROWED') THEN
    RAISE EXCEPTION 'REPAYMENT_TARGET_INVALID' USING DETAIL = '{"reason":"not_a_debt"}';
  END IF;

  FOR r IN
    SELECT t.id, t.amount - public.debt_paid(t.id) AS remaining, (t.id = v_first.id) AS is_first
    FROM public.transactions t
    WHERE t.id = v_first.id
       OR (t.user_id = v_first.user_id AND t.debt_partner_id = v_first.debt_partner_id
           AND t.type = v_first.type AND t.amount > public.debt_paid(t.id))
    ORDER BY (t.id = v_first.id) DESC, t.created_at, t.id
  LOOP
    v_last := r.id;
    IF v_left > 0 AND r.remaining > 0 THEN
      v_take := LEAST(v_left, r.remaining);
      v_ids := v_ids || r.id;
      v_amts := v_amts || v_take;
      v_left := v_left - v_take;
    END IF;
  END LOOP;

  IF v_left > 0 THEN
    i := array_position(v_ids, v_last);
    IF i IS NULL THEN
      v_ids := v_ids || v_last;
      v_amts := v_amts || v_left;
    ELSE
      v_amts[i] := v_amts[i] + v_left;
    END IF;
  END IF;

  RETURN QUERY SELECT x.id, x.amt FROM unnest(v_ids, v_amts) WITH ORDINALITY AS x(id, amt, ord) ORDER BY x.ord;
END;
$$;

-- ---------- 10. Hàm ghi (gọi bằng supabase.rpc, chạy với quyền người dùng nên RLS vẫn áp dụng) ----------

-- Tạo hoặc sửa MỘT HOẶC NHIỀU dòng trong cùng một transaction (N3).
-- p_rows: mảng JSON, mỗi phần tử:
--   id (có = sửa dòng đó, không có = tạo mới), type, amount, wallet_id, to_wallet_id, category_id,
--   debt_partner_id, new_partner_name (tạo đối tác mới nếu chưa có tên trùng), repays_transaction_id,
--   split (chỉ với DEBT_REPAYMENT tạo mới, mặc định true: chia theo plan_repayment), due_date, description, note.
-- Khi sửa, phần tử phải chứa đủ các trường (giá trị thiếu = NULL).
-- Thứ tự ghi: các dòng MỚI làm tiền vào (INCOME, DEBT_BORROWED) được ghi trước, để ca "người khác trả hộ" (Q21:
-- chi 30k + đi vay 30k) không bị chặn khi ví có ít hơn 30k (review M2 #3). Kết quả trả về vẫn theo thứ tự đầu vào.
-- Trả về mảng id các dòng đã ghi.
CREATE OR REPLACE FUNCTION public.save_transaction(p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  e RECORD;
  v_row JSONB;
  v_partner UUID;
  v_name TEXT;
  v_id UUID;
  v_target UUID;
  v_ords BIGINT[] := '{}';
  v_ids UUID[] := '{}';
  p RECORD;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'INVALID_PAYLOAD';
  END IF;

  FOR e IN
    SELECT x.value, x.ord FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS x(value, ord)
    ORDER BY CASE WHEN NULLIF(x.value->>'id', '') IS NULL AND x.value->>'type' IN ('INCOME', 'DEBT_BORROWED')
                  THEN 0 ELSE 1 END, x.ord
  LOOP
    v_row := e.value;
    v_partner := NULLIF(v_row->>'debt_partner_id', '')::UUID;
    v_name := NULLIF(btrim(COALESCE(v_row->>'new_partner_name', '')), '');
    IF v_name IS NOT NULL THEN
      SELECT id INTO v_partner FROM public.debt_partners
      WHERE user_id = v_uid AND lower(btrim(name)) = lower(v_name)
      ORDER BY created_at LIMIT 1;
      IF v_partner IS NULL THEN
        INSERT INTO public.debt_partners (user_id, name) VALUES (v_uid, v_name) RETURNING id INTO v_partner;
      END IF;
    END IF;

    IF NULLIF(v_row->>'id', '') IS NOT NULL THEN
      v_id := NULL;
      UPDATE public.transactions SET
        type = v_row->>'type',
        amount = (v_row->>'amount')::NUMERIC,
        wallet_id = (v_row->>'wallet_id')::UUID,
        to_wallet_id = NULLIF(v_row->>'to_wallet_id', '')::UUID,
        category_id = NULLIF(v_row->>'category_id', '')::UUID,
        debt_partner_id = v_partner,
        repays_transaction_id = NULLIF(v_row->>'repays_transaction_id', '')::UUID,
        due_date = NULLIF(v_row->>'due_date', '')::TIMESTAMPTZ,
        description = v_row->>'description',
        note = v_row->>'note'
      WHERE id = (v_row->>'id')::UUID AND user_id = v_uid
      RETURNING id INTO v_id;
      IF v_id IS NULL THEN RAISE EXCEPTION 'TRANSACTION_NOT_FOUND'; END IF;
      v_ords := v_ords || e.ord; v_ids := v_ids || v_id;

    ELSIF v_row->>'type' = 'DEBT_REPAYMENT' AND COALESCE((v_row->>'split')::BOOLEAN, TRUE) THEN
      v_target := NULLIF(v_row->>'repays_transaction_id', '')::UUID;
      -- Khóa các khoản nợ của đối tác này để hai lần trả cùng lúc không cùng chia vào một khoản (review M2 #9a).
      PERFORM 1 FROM public.transactions d
      WHERE d.user_id = v_uid AND d.type IN ('DEBT_LENT', 'DEBT_BORROWED')
        AND d.debt_partner_id = (SELECT t.debt_partner_id FROM public.transactions t WHERE t.id = v_target)
      FOR UPDATE;
      FOR p IN SELECT * FROM public.plan_repayment(v_target, (v_row->>'amount')::NUMERIC) LOOP
        INSERT INTO public.transactions (user_id, wallet_id, amount, type, status, repays_transaction_id,
                                         description, note, source)
        VALUES (v_uid, (v_row->>'wallet_id')::UUID, p.amount, 'DEBT_REPAYMENT', 'COMPLETED', p.debt_id,
                v_row->>'description', v_row->>'note', 'manual')
        RETURNING id INTO v_id;
        v_ords := v_ords || e.ord; v_ids := v_ids || v_id;
      END LOOP;

    ELSE
      INSERT INTO public.transactions (user_id, wallet_id, to_wallet_id, category_id, debt_partner_id, amount, type,
                                       status, repays_transaction_id, due_date, description, note, source)
      VALUES (v_uid, (v_row->>'wallet_id')::UUID, NULLIF(v_row->>'to_wallet_id', '')::UUID,
              NULLIF(v_row->>'category_id', '')::UUID, v_partner, (v_row->>'amount')::NUMERIC, v_row->>'type',
              'PENDING', NULLIF(v_row->>'repays_transaction_id', '')::UUID,
              NULLIF(v_row->>'due_date', '')::TIMESTAMPTZ, v_row->>'description', v_row->>'note', 'manual')
      RETURNING id INTO v_id;
      v_ords := v_ords || e.ord; v_ids := v_ids || v_id;
    END IF;
  END LOOP;

  RETURN (SELECT jsonb_agg(x.id ORDER BY x.o, x.n)
          FROM unnest(v_ords, v_ids) WITH ORDINALITY AS x(o, id, n));
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_transaction(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  DELETE FROM public.transactions WHERE id = p_id AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'TRANSACTION_NOT_FOUND'; END IF;
END;
$$;

-- Điều chỉnh số dư (Q3): ghi một dòng ADJUSTMENT cho phần chênh lệch. Trả về id dòng, hoặc NULL nếu không đổi.
CREATE OR REPLACE FUNCTION public.adjust_wallet_balance(p_wallet_id UUID, p_new_balance NUMERIC, p_note TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC;
  v_diff NUMERIC;
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_new_balance IS NULL OR p_new_balance = 'NaN'::NUMERIC OR p_new_balance <> trunc(p_new_balance) THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;
  SELECT balance INTO v_balance FROM public.wallets
  WHERE id = p_wallet_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WALLET_NOT_FOUND'; END IF;

  v_diff := p_new_balance - v_balance;
  IF v_diff = 0 THEN RETURN NULL; END IF;

  INSERT INTO public.transactions (user_id, wallet_id, amount, type, status, direction, description, note, source)
  VALUES (auth.uid(), p_wallet_id, abs(v_diff), 'ADJUSTMENT', 'COMPLETED', sign(v_diff)::SMALLINT,
          'Balance adjustment', NULLIF(btrim(COALESCE(p_note, '')), ''), 'manual')
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Tạo ví với số dư 0, kèm dòng ADJUSTMENT "Initial balance" nếu có số dư ban đầu (cùng một transaction).
CREATE OR REPLACE FUNCTION public.create_wallet(
  p_name TEXT,
  p_initial_balance NUMERIC DEFAULT 0,
  p_is_credit_card BOOLEAN DEFAULT FALSE,
  p_is_hidden BOOLEAN DEFAULT FALSE,
  p_is_balance_masked BOOLEAN DEFAULT FALSE,
  p_color TEXT DEFAULT NULL,
  p_icon TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_initial_balance = 'NaN'::NUMERIC OR p_initial_balance <> trunc(p_initial_balance) THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;
  INSERT INTO public.wallets (user_id, name, is_credit_card, is_hidden, is_balance_masked, color, icon)
  VALUES (auth.uid(), p_name, COALESCE(p_is_credit_card, FALSE), COALESCE(p_is_hidden, FALSE),
          COALESCE(p_is_balance_masked, FALSE), p_color, p_icon)
  RETURNING id INTO v_id;

  IF COALESCE(p_initial_balance, 0) <> 0 THEN
    INSERT INTO public.transactions (user_id, wallet_id, amount, type, status, direction, description, source)
    VALUES (auth.uid(), v_id, abs(p_initial_balance), 'ADJUSTMENT', 'COMPLETED', sign(p_initial_balance)::SMALLINT,
            'Initial balance', 'manual');
  END IF;
  RETURN v_id;
END;
$$;

-- ---------- 11. Chuyển dữ liệu cũ (Q4; dữ liệu production là dữ liệu test theo Q18-Q20) ----------
-- Tắt trigger trong lúc chuyển để số dư các ví KHÔNG đổi một đồng nào. Gọi lại nhiều lần vẫn an toàn.
CREATE OR REPLACE FUNCTION public._migrate_legacy_money_data()
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w RECORD;
BEGIN
  ALTER TABLE public.transactions DISABLE TRIGGER USER;

  -- (a) Khoản trả đã liên kết qua cột cũ repaid_by_transaction_id: trỏ ngược về nợ gốc, lấy chiều từ nợ gốc.
  UPDATE public.transactions r
  SET repays_transaction_id = d.id,
      direction = CASE d.type WHEN 'DEBT_LENT' THEN 1 ELSE -1 END
  FROM public.transactions d
  WHERE d.repaid_by_transaction_id = r.id
    AND d.type IN ('DEBT_LENT', 'DEBT_BORROWED')
    AND r.type = 'DEBT_REPAYMENT'
    AND r.direction IS NULL;

  -- (b) Khoản trả "mồ côi": giữ đúng chiều mà trigger cũ đang áp (khoản PENDING mới nhất của đối tác, không có thì −1).
  UPDATE public.transactions r
  SET direction = COALESCE((
        SELECT CASE d.type WHEN 'DEBT_LENT' THEN 1 ELSE -1 END
        FROM public.transactions d
        WHERE d.debt_partner_id = r.debt_partner_id AND d.status = 'PENDING'
          AND d.type IN ('DEBT_LENT', 'DEBT_BORROWED')
        ORDER BY d.created_at DESC LIMIT 1), -1)
  WHERE r.type = 'DEBT_REPAYMENT' AND r.direction IS NULL;

  -- (c) Trạng thái nợ tính theo tổng đã trả (Q13 = A).
  UPDATE public.transactions d
  SET status = CASE WHEN public.debt_paid(d.id) >= d.amount THEN 'COMPLETED' ELSE 'PENDING' END
  WHERE d.type IN ('DEBT_LENT', 'DEBT_BORROWED');

  ALTER TABLE public.transactions ENABLE TRIGGER USER;

  -- (d) Tính lại "số dư sau giao dịch" theo luật mới. Không đụng tới wallets.balance.
  FOR w IN SELECT id FROM public.wallets LOOP
    PERFORM public.recalc_wallet_history(w.id);
  END LOOP;
END;
$$;

SELECT public._migrate_legacy_money_data();

ALTER TABLE public.transactions VALIDATE CONSTRAINT transactions_direction_check;

-- ---------- 12. Quyền gọi hàm ----------
REVOKE ALL ON FUNCTION public._migrate_legacy_money_data() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._user_exists(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recalc_wallet_history(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.debt_paid(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plan_repayment(UUID, NUMERIC) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_transaction(JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_transaction(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.adjust_wallet_balance(UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_wallet(TEXT, NUMERIC, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.debt_paid(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plan_repayment(UUID, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_transaction(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_transaction(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_wallet_balance(UUID, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_wallet(TEXT, NUMERIC, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, TEXT) TO authenticated;
