-- Đồng bộ thông báo ngân hàng: gộp 3 migration cũ của nhánh bank-sync-wip (S0).
-- Cột transactions.source đã có từ migration 20260102000000.
-- Chưa chạy ở đâu. S1 sẽ thêm user_id + RLS, sync_keys; S2 thêm ví/danh mục cho mẫu và hàm save_synced_transaction.

CREATE TABLE IF NOT EXISTS public.raw_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app TEXT NOT NULL,
  text TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  parsed BOOLEAN NOT NULL DEFAULT FALSE,
  parse_error TEXT,
  expense_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.parser_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app TEXT NOT NULL,
  template TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'ignore')),
  priority INT NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS bật, chưa có policy: chỉ service role đọc/ghi. (Bản cũ cho mọi user đọc mọi thông báo: đã bỏ, xem BACKLOG D2.)
ALTER TABLE public.raw_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parser_templates ENABLE ROW LEVEL SECURITY;
