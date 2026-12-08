alter table public.test_results
  add column if not exists review_snapshot jsonb;

comment on column public.test_results.review_snapshot is
  'Server-derived immutable question and answer-key snapshot for historical answer review.';
