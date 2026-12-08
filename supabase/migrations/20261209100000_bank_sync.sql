-- Đồng bộ thông báo ngân hàng (spec: docs/product/features/bank-notification-sync.md).
-- Thay cho 3 migration cũ của nhánh bank-sync-wip. Cột transactions.source đã có từ 20260102000000.
-- S1: khóa đồng bộ, thông báo thô và mẫu theo tài khoản (user_id + RLS).
-- S2 sẽ thêm: hàm save_synced_transaction, transactions.bank_matched_at.

-- 1. Khóa đồng bộ (Q27): mỗi tài khoản tối đa 1 khóa, chỉ lưu mã băm SHA-256.
CREATE TABLE public.sync_keys (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.sync_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_keys: read own" ON public.sync_keys FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "sync_keys: delete own" ON public.sync_keys FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE ON public.sync_keys FROM anon, authenticated;

-- Tạo khóa mới (thay khóa cũ). Trả khóa gốc đúng một lần; DB chỉ giữ mã băm.
CREATE OR REPLACE FUNCTION public.rotate_sync_key()
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_key TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  -- 2 UUID v4 = 244 bit ngẫu nhiên từ bộ sinh số an toàn của Postgres
  v_key := 'bsk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.sync_keys (user_id, key_hash)
  VALUES (v_uid, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  ON CONFLICT (user_id) DO UPDATE SET key_hash = EXCLUDED.key_hash, created_at = NOW();
  RETURN v_key;
END;
$$;
REVOKE ALL ON FUNCTION public.rotate_sync_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_sync_key() TO authenticated;

-- 2. Mẫu bóc tách theo tài khoản (Q28, Q29).
CREATE TABLE public.parser_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  app TEXT NOT NULL CHECK (length(app) BETWEEN 1 AND 100),
  template TEXT NOT NULL CHECK (length(template) BETWEEN 1 AND 2000),
  type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'ignore')),
  wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  priority INT NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX parser_templates_user_idx ON public.parser_templates (user_id);
ALTER TABLE public.parser_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "parser_templates: own rows" ON public.parser_templates FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Mẫu chỉ được trỏ tới ví và danh mục của chính chủ mẫu.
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
  RETURN NEW;
END;
$$;
CREATE TRIGGER parser_templates_check_owner
  BEFORE INSERT OR UPDATE ON public.parser_templates
  FOR EACH ROW EXECUTE FUNCTION public.parser_templates_check_owner();

-- 3. Thông báo thô. Chỉ edge function (service role) ghi; người dùng đọc và xóa của mình.
CREATE TABLE public.raw_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app TEXT NOT NULL,
  text TEXT NOT NULL,
  text_hash TEXT NOT NULL,                  -- SHA-256 của nguyên văn, dùng chống trùng (Q31)
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- pending: mới lưu, chưa xử lý (S1) · unparsed · ignored · duplicate · created · matched
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'unparsed', 'ignored', 'duplicate', 'created', 'matched')),
  reason TEXT,
  template_id UUID REFERENCES public.parser_templates(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  amount NUMERIC(15,2),
  ref TEXT,
  bank_balance NUMERIC(15,2),               -- số dư ngân hàng báo (thẻ tín dụng: đã đổi dấu dư nợ)
  balance_diff NUMERIC(15,2)                -- số dư Budger − số dư ngân hàng sau khi ghi (Q33)
);
CREATE INDEX raw_notifications_user_time_idx ON public.raw_notifications (user_id, received_at DESC);
ALTER TABLE public.raw_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "raw_notifications: read own" ON public.raw_notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "raw_notifications: delete own" ON public.raw_notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE ON public.raw_notifications FROM anon, authenticated;
