-- Persist the source-question mapping for each attempt so the owner can reopen
-- a historical answer review without exposing the answer key to the browser.
BEGIN;

ALTER TABLE public.test_results
  ADD COLUMN IF NOT EXISTS question_ids jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.test_results.question_ids IS
  'Maps attempt-local question numbers to immutable question_bank UUIDs for authenticated historical review.';

COMMIT;
