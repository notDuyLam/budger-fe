-- Add source column to transactions table
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual';

-- Create raw_notifications table for storing incoming bank notifications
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

-- Enable RLS
ALTER TABLE public.raw_notifications ENABLE ROW LEVEL SECURITY;

-- Read-only policy for authenticated user to view unparsed notifications in /unparsed
DROP POLICY IF EXISTS "Allow authenticated users to read raw_notifications" ON public.raw_notifications;
CREATE POLICY "Allow authenticated users to read raw_notifications"
  ON public.raw_notifications
  FOR SELECT
  TO authenticated
  USING (true);
