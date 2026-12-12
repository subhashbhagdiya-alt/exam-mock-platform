-- Preserve the displayed option order so historical answer reviews
-- can accurately mark the user's selected option after randomized tests.
alter table public.test_results
  add column if not exists option_order jsonb not null default '{}'::jsonb;

-- Keep the database cleanup schedule reproducible in managed environments.
create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'exam-prep-delete-test-results-after-7-days'
  ) then
    perform cron.schedule(
      'exam-prep-delete-test-results-after-7-days',
      '0 * * * *',
      $job$delete from public.test_results where created_at < now() - interval '7 days'$job$
    );
  end if;
end
$$;
