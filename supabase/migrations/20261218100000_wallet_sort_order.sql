-- Thứ tự ví do người dùng tự sắp (kéo thả trên Dashboard). NULL = chưa sắp, xếp cuối theo created_at.
-- Không đụng tiền: chỉ thêm cột hiển thị.
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS sort_order INTEGER;
GRANT UPDATE (sort_order) ON public.wallets TO authenticated;

-- Lưu cả thứ tự trong một lệnh (atomic). SECURITY INVOKER: RLS chỉ cho sửa ví của chính mình;
-- id của người khác hoặc không tồn tại bị bỏ qua lặng lẽ.
CREATE OR REPLACE FUNCTION public.reorder_wallets(p_ids UUID[])
RETURNS INTEGER
LANGUAGE sql
SET search_path = public
AS $$
  WITH upd AS (
    UPDATE public.wallets w
       SET sort_order = o.pos
      FROM unnest(p_ids) WITH ORDINALITY AS o(id, pos)
     WHERE w.id = o.id
       AND w.user_id = auth.uid()
    RETURNING 1
  )
  SELECT count(*)::INTEGER FROM upd;
$$;

REVOKE ALL ON FUNCTION public.reorder_wallets(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_wallets(UUID[]) TO authenticated;
