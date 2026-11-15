-- Migration: Add 'ignore' type to parser_templates
ALTER TABLE public.parser_templates
  DROP CONSTRAINT IF EXISTS parser_templates_type_check;

ALTER TABLE public.parser_templates
  ADD CONSTRAINT parser_templates_type_check
  CHECK (type IN ('expense', 'income', 'ignore'));
