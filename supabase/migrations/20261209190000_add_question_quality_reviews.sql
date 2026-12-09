-- Store an auditable quality decision for every AI-reviewed question.
-- No client role can read or write this table; the server worker uses the service role.
BEGIN;

CREATE TABLE IF NOT EXISTS public.question_quality_reviews (
  question_id uuid PRIMARY KEY REFERENCES public.question_bank(id) ON DELETE CASCADE,
  quality_score smallint NOT NULL CHECK (quality_score BETWEEN 0 AND 100),
  auto_publish_eligible boolean NOT NULL DEFAULT false,
  reviewer_provider text NOT NULL,
  reviewer_model text NOT NULL,
  gate_version text NOT NULL,
  checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.question_quality_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.question_quality_reviews FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS question_quality_reviews_auto_publish_eligible_idx
  ON public.question_quality_reviews (auto_publish_eligible, created_at DESC);

COMMENT ON TABLE public.question_quality_reviews IS
  'Server-only audit trail for AI blind verification. Auto-published questions must have a passing audit row.';

COMMIT;
