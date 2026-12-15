-- Đồng bộ ngân hàng: thẻ "Ngân hàng đã ghi N khoản" trên Dashboard (Q40, Q41).
-- Chỉ THÊM: một cột "đã xem lúc" và một hàm đánh dấu đã xem. Không đổi dữ liệu cũ, không đụng tiền.

ALTER TABLE public.raw_notifications ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS raw_notifications_unreviewed_idx ON public.raw_notifications (user_id)
  WHERE reviewed_at IS NULL AND status IN ('created', 'matched');

-- Đánh dấu đã xem các thông báo đã ghi tiền, theo id giao dịch (thẻ tóm tắt và hộp hỏi Q39 đều có id giao dịch).
-- Người dùng không có quyền UPDATE raw_notifications (BUG-036), nên đi qua hàm này. Trả về số dòng đã đánh dấu.
CREATE OR REPLACE FUNCTION public.mark_sync_reviewed(p_transaction_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  UPDATE public.raw_notifications SET reviewed_at = NOW()
  WHERE user_id = auth.uid() AND transaction_id = ANY(p_transaction_ids)
    AND status IN ('created', 'matched') AND reviewed_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_sync_reviewed(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_sync_reviewed(UUID[]) TO authenticated;
