create table if not exists public.one_time_access_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  session_hash text unique check (session_hash is null or session_hash ~ '^[0-9a-f]{64}$'),
  session_expires_at timestamptz
);
alter table public.one_time_access_links enable row level security;
revoke all on public.one_time_access_links from public, anon, authenticated;

create or replace function public.consume_one_time_access_link(p_token_hash text, p_session_hash text)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare v_exp timestamptz;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' or p_session_hash !~ '^[0-9a-f]{64}$' then return null; end if;
  update public.one_time_access_links
     set consumed_at = now(),
         session_hash = p_session_hash,
         session_expires_at = now() + interval '30 days'
   where token_hash = p_token_hash
     and consumed_at is null
     and expires_at > now()
  returning session_expires_at into v_exp;
  return v_exp;
end;
$$;

create or replace function public.validate_one_time_access_session(p_session_hash text)
returns boolean
language sql
security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.one_time_access_links
     where session_hash = p_session_hash
       and consumed_at is not null
       and session_expires_at > now()
  );
$$;

revoke all on function public.consume_one_time_access_link(text,text) from public, anon, authenticated;
revoke all on function public.validate_one_time_access_session(text) from public, anon, authenticated;
grant execute on function public.consume_one_time_access_link(text,text) to service_role;
grant execute on function public.validate_one_time_access_session(text) to service_role;
