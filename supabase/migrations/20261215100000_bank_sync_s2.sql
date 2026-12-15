-- Đồng bộ ngân hàng S2: ghi tiền từ thông báo (spec: docs/product/features/bank-notification-sync.md, mục Output bước 4-5).
-- Kèm sửa reviewer S1: BUG-033 (không xóa thông báo đã ghi tiền), BUG-036 (quyền mặc định), BUG-038 (loại danh mục).

-- 1. Cột mới
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS bank_matched_at TIMESTAMPTZ;  -- dòng tự ghi đã khớp ngân hàng (Q25)
ALTER TABLE public.raw_notifications ADD COLUMN IF NOT EXISTS wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS raw_notifications_dedupe_idx ON public.raw_notifications (user_id, status, text_hash);
CREATE INDEX IF NOT EXISTS raw_notifications_tx_idx ON public.raw_notifications (transaction_id);

-- 2. BUG-036: bỏ hết quyền mặc định thừa của anon/authenticated trên 3 bảng mới (RLS không chặn TRUNCATE).
REVOKE ALL ON public.sync_keys, public.raw_notifications, public.parser_templates FROM anon;
REVOKE INSERT, UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.sync_keys, public.raw_notifications FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.parser_templates FROM authenticated;

-- 3. BUG-033: chỉ xóa được thông báo chưa ghi tiền. Dòng created/matched là dấu chống trùng, xóa đi thì gửi lại sẽ ghi lần 2.
DROP POLICY IF EXISTS "raw_notifications: delete own" ON public.raw_notifications;
CREATE POLICY "raw_notifications: delete own unprocessed" ON public.raw_notifications FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND status IN ('pending', 'unparsed', 'ignored', 'duplicate'));

-- 4. BUG-038: danh mục của mẫu phải cùng loại (mẫu chi → danh mục EXPENSE, mẫu thu → INCOME; mẫu bỏ qua không có danh mục).
CREATE OR REPLACE FUNCTION public.parser_templates_check_owner()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.wallet_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.wallets WHERE id = NEW.wallet_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'WALLET_NOT_OWNED';
  END IF;
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories WHERE id = NEW.category_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'CATEGORY_NOT_OWNED';
  END IF;
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories WHERE id = NEW.category_id AND type = upper(NEW.type)) THEN
    RAISE EXCEPTION 'CATEGORY_TYPE_MISMATCH';
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Người dùng đánh dấu "bỏ qua" một thông báo chưa xử lý (không có quyền UPDATE trực tiếp).
CREATE OR REPLACE FUNCTION public.ignore_notification(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  UPDATE public.raw_notifications SET status = 'ignored', reason = 'ignored by user'
  WHERE id = p_id AND user_id = auth.uid() AND status IN ('pending', 'unparsed');
  IF NOT FOUND THEN RAISE EXCEPTION 'NOTIFICATION_NOT_IGNORABLE'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.ignore_notification(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ignore_notification(UUID) TO authenticated;

-- 6. Ghi tiền từ một thông báo đã khớp mẫu (Q25, Q26, Q31, Q33). Chỉ service role gọi.
-- Ví, danh mục, chủ sở hữu lấy từ mẫu và thông báo trong DB, không lấy từ người gọi.
-- Trả: created | matched | duplicate | unparsed | <trạng thái hiện có nếu đã xử lý trước đó>.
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
  IF v_raw.reason LIKE 'invalid_%' THEN RETURN v_raw.status; END IF;                -- BUG-034: body hỏng không đem áp mẫu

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
      AND CASE WHEN NULLIF(p_ref, '') IS NOT NULL THEN r.ref = p_ref AND r.app = v_raw.app
               ELSE r.text_hash = v_raw.text_hash
                    AND r.received_at BETWEEN v_raw.received_at - v_window AND v_raw.received_at + v_window END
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
      balance_diff = CASE WHEN v_bank IS NULL THEN NULL
                          ELSE (SELECT balance FROM public.wallets WHERE id = v_wallet.id) - v_bank END
  WHERE id = p_raw_id;
  RETURN v_status;
END;
$$;
REVOKE ALL ON FUNCTION public.save_synced_transaction(UUID, UUID, NUMERIC, TEXT, TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_synced_transaction(UUID, UUID, NUMERIC, TEXT, TEXT, NUMERIC) TO service_role;
