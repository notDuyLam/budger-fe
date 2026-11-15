-- Migration: Create parser_templates table
CREATE TABLE IF NOT EXISTS public.parser_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app TEXT NOT NULL,
  template TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  priority INT NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.parser_templates ENABLE ROW LEVEL SECURITY;
-- No policies: service role only (same as raw_notifications).
