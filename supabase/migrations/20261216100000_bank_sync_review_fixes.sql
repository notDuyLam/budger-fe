-- Sửa theo reviewer S2 (2026-12-16): chống trùng khi mẫu đổi {ref} (#1), balance_diff theo số dư ngay sau giao dịch (#2),
-- kiểm "invalid_" bằng starts_with thay LIKE (#5). Chỉ thay thân hàm, quyền giữ nguyên.
CREATE OR REPLACE FUNCTION public.save_synced_transaction(
  p_raw_id UUID,
  p_template_id UUID,
  p_amount NUMERIC,
  p_description TEXT,
  p_ref TEXT DEFAULT NULL,
  p_bank_balance NUMERIC DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw public.raw_notifications%ROWTYPE;
  v_tpl public.parser_templates%ROWTYPE;
  v_wallet public.wallets%ROWTYPE;
  v_type TEXT;
  v_effect NUMERIC;
  v_bank NUMERIC;
  v_window INTERVAL;
  v_tx UUID;
  v_status TEXT;
BEGIN
  SELECT * INTO v_raw FROM public.raw_notifications WHERE id = p_raw_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOTIFICATION_NOT_FOUND'; END IF;

  -- Một tài khoản xử lý tuần tự: hai thông báo trùng đến cùng lúc không cùng lọt qua bước chống trùng.
  PERFORM pg_advisory_xact_lock(hashtextextended('bank_sync:' || v_raw.user_id::text, 0));
  SELECT * INTO v_raw FROM public.raw_notifications WHERE id = p_raw_id FOR UPDATE;
  IF v_raw.status NOT IN ('pending', 'unparsed') THEN RETURN v_raw.status; END IF;  -- đã xử lý: không làm lại
  IF starts_with(COALESCE(v_raw.reason, ''), 'invalid_') THEN RETURN v_raw.status; END IF;                -- BUG-034: body hỏng không đem áp mẫu

  SELECT * INTO v_tpl FROM public.parser_templates WHERE id = p_template_id AND user_id = v_raw.user_id;
  IF NOT FOUND OR v_tpl.type NOT IN ('expense', 'income') THEN RAISE EXCEPTION 'TEMPLATE_NOT_USABLE'; END IF;

  UPDATE public.raw_notifications
  SET template_id = v_tpl.id, amount = p_amount, ref = NULLIF(p_ref, '')
  WHERE id = p_raw_id;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> trunc(p_amount) THEN
    UPDATE public.raw_notifications SET status = 'unparsed', reason = 'invalid amount' WHERE id = p_raw_id;
    RETURN 'unparsed';
  END IF;

  SELECT * INTO v_wallet FROM public.wallets WHERE id = v_tpl.wallet_id AND user_id = v_raw.user_id;
  IF NOT FOUND THEN  -- Q28: không đoán ví
    UPDATE public.raw_notifications SET status = 'unparsed', reason = 'template has no wallet' WHERE id = p_raw_id;
    RETURN 'unparsed';
  END IF;

  v_type := CASE v_tpl.type WHEN 'expense' THEN 'EXPENSE' ELSE 'INCOME' END;
  v_effect := CASE v_type WHEN 'EXPENSE' THEN -p_amount ELSE p_amount END;
  -- Thẻ tín dụng: {balance} là dư nợ, số dư ví = − dư nợ.
  v_bank := CASE WHEN p_bank_balance IS NULL THEN NULL
                 WHEN COALESCE(v_wallet.is_credit_card, FALSE) THEN -p_bank_balance ELSE p_bank_balance END;
  v_window := CASE WHEN v_bank IS NULL THEN INTERVAL '10 minutes' ELSE INTERVAL '24 hours' END;

  -- Chống trùng (Q6, Q31): cùng mã GD của cùng app; không có mã thì cùng nguyên văn trong khung thời gian.
  IF EXISTS (
    SELECT 1 FROM public.raw_notifications r
    WHERE r.user_id = v_raw.user_id AND r.id <> v_raw.id AND r.status IN ('created', 'matched')
      AND ((NULLIF(p_ref, '') IS NOT NULL AND r.ref = p_ref AND r.app = v_raw.app)
           -- cùng nguyên văn luôn là trùng, kể cả khi mẫu cũ không tách {ref} (review S2 #1)
           OR (r.text_hash = v_raw.text_hash
               AND r.received_at BETWEEN v_raw.received_at - v_window AND v_raw.received_at + v_window))
  ) THEN
    UPDATE public.raw_notifications SET status = 'duplicate', reason = 'already recorded', wallet_id = v_wallet.id
    WHERE id = p_raw_id;
    RETURN 'duplicate';
  END IF;

  -- Q25: khớp giao dịch tự ghi cùng ví, cùng ảnh hưởng lên ví (chiều + số tiền), trong ±2 giờ, chưa khớp phía ví này.
  -- Tính cả chuyển ví: ví nguồn bị trừ, ví đích được cộng (mỗi phía khớp một thông báo riêng).
  SELECT t.id INTO v_tx
  FROM public.transactions t
  WHERE t.user_id = v_raw.user_id
    AND t.source IS DISTINCT FROM 'notification'
    AND t.type <> 'ADJUSTMENT'
    AND t.created_at BETWEEN v_raw.received_at - INTERVAL '2 hours' AND v_raw.received_at + INTERVAL '2 hours'
    AND ((t.wallet_id = v_wallet.id AND public.tx_effect(t.type, t.amount, t.direction) = v_effect)
      OR (t.type = 'TRANSFER' AND t.to_wallet_id = v_wallet.id AND t.amount = v_effect))
    AND NOT EXISTS (
      SELECT 1 FROM public.raw_notifications r
      WHERE r.transaction_id = t.id AND r.wallet_id = v_wallet.id AND r.status IN ('created', 'matched'))
  ORDER BY abs(extract(epoch FROM t.created_at - v_raw.received_at)), t.created_at
  LIMIT 1
  FOR UPDATE;

  IF v_tx IS NOT NULL THEN
    UPDATE public.transactions SET bank_matched_at = NOW() WHERE id = v_tx;
    v_status := 'matched';
  ELSE
    INSERT INTO public.transactions (user_id, wallet_id, category_id, amount, type, status, description, source, created_at)
    VALUES (v_raw.user_id, v_wallet.id, v_tpl.category_id, p_amount, v_type, 'COMPLETED',
            left(COALESCE(NULLIF(trim(p_description), ''), v_raw.app), 200), 'notification', v_raw.received_at)
    RETURNING id INTO v_tx;
    v_status := 'created';
  END IF;

  -- Q33: so số dư Budger với số dư ngân hàng (chỉ ghi lại, cảnh báo ở S3; không tự điều chỉnh).
  UPDATE public.raw_notifications
  SET status = v_status, reason = NULL, wallet_id = v_wallet.id, transaction_id = v_tx, bank_balance = v_bank,
      -- So với số dư Budger NGAY SAU giao dịch đó (không phải số dư hiện tại), để xử lý lại thông báo cũ không báo lệch sai.
      balance_diff = CASE WHEN v_bank IS NULL THEN NULL ELSE (
        SELECT CASE WHEN t.wallet_id = v_wallet.id THEN t.wallet_balance_after ELSE t.to_wallet_balance_after END
        FROM public.transactions t WHERE t.id = v_tx) - v_bank END
  WHERE id = p_raw_id;
  RETURN v_status;
END;
$$;
REVOKE ALL ON FUNCTION public.save_synced_transaction(UUID, UUID, NUMERIC, TEXT, TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_synced_transaction(UUID, UUID, NUMERIC, TEXT, TEXT, NUMERIC) TO service_role;
