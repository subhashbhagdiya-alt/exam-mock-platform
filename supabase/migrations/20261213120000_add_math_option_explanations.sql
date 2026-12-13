-- Add structured per-option and deep mathematics explanations.
-- Answer material remains server-only and is returned only by the authenticated test-session review route.
BEGIN;
ALTER TABLE public.question_bank
  ADD COLUMN IF NOT EXISTS option_explanations_hi jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS option_explanations_en jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS solution_steps_hi text,
  ADD COLUMN IF NOT EXISTS solution_steps_en text,
  ADD COLUMN IF NOT EXISTS shortcut_hi text,
  ADD COLUMN IF NOT EXISTS shortcut_en text,
  ADD COLUMN IF NOT EXISTS vedic_trick_hi text,
  ADD COLUMN IF NOT EXISTS vedic_trick_en text,
  ADD COLUMN IF NOT EXISTS exam_tip_hi text,
  ADD COLUMN IF NOT EXISTS exam_tip_en text;

ALTER TABLE public.question_bank
  ADD CONSTRAINT question_bank_option_explanations_hi_array
    CHECK (jsonb_typeof(option_explanations_hi) = 'array' AND jsonb_array_length(option_explanations_hi) IN (0, 4)),
  ADD CONSTRAINT question_bank_option_explanations_en_array
    CHECK (jsonb_typeof(option_explanations_en) = 'array' AND jsonb_array_length(option_explanations_en) IN (0, 4));

COMMENT ON COLUMN public.question_bank.option_explanations_hi IS
  'Four Hindi option explanations in original option order; server-only answer material.';
COMMENT ON COLUMN public.question_bank.option_explanations_en IS
  'Four English option explanations in original option order; server-only answer material.';
COMMIT;
