-- Đồng bộ ngân hàng: sửa BUG-039, và 2 khe "đọc lại rồi mới ghi" (reviewer S2b #1, S3 #2).

-- 1. BUG-039: sửa số tiền/ví/loại của dòng đã khớp ngân hàng thì bỏ nhãn "Bank ✓" (dòng không còn đúng khoản ngân hàng báo).
CREATE OR REPLACE FUNCTION public.tx_clear_bank_match()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.bank_matched_at IS NOT NULL AND NEW.bank_matched_at IS NOT DISTINCT FROM OLD.bank_matched_at AND (
       NEW.amount IS DISTINCT FROM OLD.amount OR NEW.wallet_id IS DISTINCT FROM OLD.wallet_id
       OR NEW.to_wallet_id IS DISTINCT FROM OLD.to_wallet_id OR NEW.type IS DISTINCT FROM OLD.type) THEN
    NEW.bank_matched_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tx_clear_bank_match ON public.transactions;
CREATE TRIGGER tx_clear_bank_match BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.tx_clear_bank_match();

-- 2. Đổi danh mục / mô tả / ghi chú mà KHÔNG gửi lại số tiền, ví, loại (save_transaction ghi lại cả các cột đó, nên dữ liệu
-- client đã cũ có thể đưa số tiền về giá trị cũ). Dùng cho thẻ tóm tắt Dashboard và "cập nhật dòng ngân hàng" (Q39).
-- Tham số NULL = giữ nguyên. Không đụng tiền: trigger số dư không chạy vì không đổi cột tiền.
CREATE OR REPLACE FUNCTION public.update_transaction_details(
  p_id UUID, p_category_id UUID DEFAULT NULL, p_description TEXT DEFAULT NULL, p_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_type TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  SELECT type INTO v_type FROM public.transactions WHERE id = p_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TRANSACTION_NOT_FOUND'; END IF;
  IF p_category_id IS NOT NULL AND (v_type NOT IN ('INCOME', 'EXPENSE') OR NOT EXISTS (
       SELECT 1 FROM public.categories WHERE id = p_category_id AND user_id = auth.uid() AND type = v_type)) THEN
    RAISE EXCEPTION 'CATEGORY_NOT_OWNED';
  END IF;
  UPDATE public.transactions SET
    category_id = COALESCE(p_category_id, category_id),
    description = COALESCE(NULLIF(btrim(p_description), ''), description),
    note = COALESCE(NULLIF(btrim(p_note), ''), note)
  WHERE id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.update_transaction_details(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_transaction_details(UUID, UUID, TEXT, TEXT) TO authenticated;

-- 3. Sửa số dư: nhận thêm số dư người dùng đang nhìn thấy; khác số dư thật (vd ngân hàng vừa ghi thêm) thì từ chối,
-- để khoản vừa ghi không bị "xóa tác dụng". NULL = không kiểm (giữ hành vi cũ). Đổi chữ ký nên phải DROP bản 3 tham số.
DROP FUNCTION IF EXISTS public.adjust_wallet_balance(UUID, NUMERIC, TEXT);
CREATE OR REPLACE FUNCTION public.adjust_wallet_balance(
  p_wallet_id UUID, p_new_balance NUMERIC, p_note TEXT DEFAULT NULL, p_expected_balance NUMERIC DEFAULT NULL
)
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
  IF p_expected_balance IS NOT NULL AND p_expected_balance <> v_balance THEN
    RAISE EXCEPTION 'BALANCE_CHANGED' USING DETAIL = json_build_object('balance', v_balance)::text;
  END IF;

  v_diff := p_new_balance - v_balance;
  IF v_diff = 0 THEN RETURN NULL; END IF;

  INSERT INTO public.transactions (user_id, wallet_id, amount, type, status, direction, description, note, source)
  VALUES (auth.uid(), p_wallet_id, abs(v_diff), 'ADJUSTMENT', 'COMPLETED', sign(v_diff)::SMALLINT,
          'Balance adjustment', NULLIF(btrim(COALESCE(p_note, '')), ''), 'manual')
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.adjust_wallet_balance(UUID, NUMERIC, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_wallet_balance(UUID, NUMERIC, TEXT, NUMERIC) TO authenticated;

-- BUG-037 (edge function đếm thông báo 1 phút gần nhất) dùng chỉ mục raw_notifications_user_time_idx đã có từ 20261209100000.
