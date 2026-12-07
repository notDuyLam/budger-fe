-- Người dùng duyệt 2026-12-07.
-- 1. BUG-010: không xóa ví / đối tác đã có giao dịch (gợi ý ẩn ví). Ví chỉ có dòng ADJUSTMENT (ví dụ tạo nhầm kèm số dư
--    ban đầu) vẫn xóa được: không ảnh hưởng ví nào khác.
-- 2. BUG-015: lưu chống trùng. Client gửi kèm mã lần lưu (p_request_id); gửi lại cùng mã (mạng chập chờn, bấm Lưu lại)
--    thì trả lại kết quả lần trước, không ghi thêm.

-- ---------- 1. Luật xóa ----------
CREATE OR REPLACE FUNCTION public.wallet_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public._user_exists(OLD.user_id) THEN RETURN OLD; END IF; -- đang xóa tài khoản: để cascade chạy
  IF EXISTS (SELECT 1 FROM public.transactions
             WHERE (wallet_id = OLD.id AND type <> 'ADJUSTMENT') OR to_wallet_id = OLD.id) THEN
    RAISE EXCEPTION 'WALLET_HAS_TRANSACTIONS';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS wallet_before_delete ON public.wallets;
CREATE TRIGGER wallet_before_delete
  BEFORE DELETE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.wallet_before_delete();

CREATE OR REPLACE FUNCTION public.partner_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public._user_exists(OLD.user_id) THEN RETURN OLD; END IF;
  IF EXISTS (SELECT 1 FROM public.transactions WHERE debt_partner_id = OLD.id) THEN
    RAISE EXCEPTION 'PARTNER_HAS_TRANSACTIONS';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS partner_before_delete ON public.debt_partners;
CREATE TRIGGER partner_before_delete
  BEFORE DELETE ON public.debt_partners
  FOR EACH ROW EXECUTE FUNCTION public.partner_before_delete();

-- ---------- 2. Lưu chống trùng ----------
-- shortcut: không dọn dòng cũ (mỗi lần lưu một dòng nhỏ); thêm việc dọn định kỳ khi bảng lớn.
CREATE TABLE IF NOT EXISTS public.save_requests (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, request_id)
);
ALTER TABLE public.save_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage their own save requests" ON public.save_requests;
CREATE POLICY "Users can manage their own save requests"
  ON public.save_requests FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
REVOKE ALL ON public.save_requests FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.save_requests TO authenticated;

-- Bọc quanh save_transaction(JSONB) (không đổi logic tiền). Hai lần gọi cùng mã cùng lúc: lần sau chờ khóa khóa chính
-- tới khi lần trước xong, rồi trả lại kết quả của lần trước. Lần trước lỗi thì cả dòng mã bị hủy theo, gửi lại được.
CREATE OR REPLACE FUNCTION public.save_transaction(p_rows JSONB, p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_result JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_request_id IS NULL THEN RETURN public.save_transaction(p_rows); END IF;

  INSERT INTO public.save_requests (user_id, request_id) VALUES (v_uid, p_request_id) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    SELECT result INTO v_result FROM public.save_requests WHERE user_id = v_uid AND request_id = p_request_id;
    RETURN v_result;
  END IF;

  v_result := public.save_transaction(p_rows);
  UPDATE public.save_requests SET result = v_result WHERE user_id = v_uid AND request_id = p_request_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_transaction(JSONB, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_transaction(JSONB, UUID) TO authenticated;
