-- WriteForm · Supabase schema
--
-- Run this once in your project's SQL editor (Dashboard → SQL → New query).
--
-- Design: the anon key is public, so the tables are not readable by it at all.
-- Respondents submit through wf_submit(); the owner reads through
-- wf_pull_responses(), which only returns rows when the caller supplies the
-- form's secret owner key. That key is generated in the builder, stored in the
-- owner's browser, and never placed in a share link.

create table if not exists public.wf_responses (
  id text primary key,
  form_id text not null,
  submitted_at timestamptz not null default now(),
  answers jsonb not null default '{}'::jsonb
);

create index if not exists wf_responses_form_id_idx
  on public.wf_responses (form_id);

create table if not exists public.wf_forms (
  form_id text primary key,
  owner_key text not null,
  created_at timestamptz not null default now()
);

alter table public.wf_responses enable row level security;
alter table public.wf_forms enable row level security;

-- Nothing is reachable directly with the public key.
revoke all on public.wf_responses from anon, authenticated;
revoke all on public.wf_forms from anon, authenticated;

-- Claim a form id with an owner key. First writer wins; calling it again with
-- the same key is a no-op, so the builder can call it on every save.
create or replace function public.wf_claim_form(p_form_id text, p_read_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_form_id is null or p_read_key is null or length(p_read_key) < 16 then
    return false;
  end if;

  insert into public.wf_forms (form_id, owner_key)
  values (p_form_id, p_read_key)
  on conflict (form_id) do nothing;

  return exists (
    select 1 from public.wf_forms
    where form_id = p_form_id and owner_key = p_read_key
  );
end;
$$;

-- Accept one finished answer. Duplicate ids are ignored, so retries are safe.
create or replace function public.wf_submit(
  p_form_id text,
  p_id text,
  p_submitted_at timestamptz,
  p_answers jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.wf_responses (id, form_id, submitted_at, answers)
  values (
    p_id,
    p_form_id,
    coalesce(p_submitted_at, now()),
    coalesce(p_answers, '{}'::jsonb)
  )
  on conflict (id) do nothing;
$$;

-- Read every answer for a form, but only with the matching owner key.
create or replace function public.wf_pull_responses(p_form_id text, p_read_key text)
returns setof public.wf_responses
language sql
security definer
set search_path = public
as $$
  select r.*
  from public.wf_responses r
  join public.wf_forms f on f.form_id = r.form_id
  where r.form_id = p_form_id
    and f.owner_key = p_read_key
  order by r.submitted_at asc;
$$;

revoke all on function public.wf_claim_form(text, text) from public;
revoke all on function public.wf_submit(text, text, timestamptz, jsonb) from public;
revoke all on function public.wf_pull_responses(text, text) from public;

grant execute on function public.wf_claim_form(text, text) to anon, authenticated;
grant execute on function public.wf_submit(text, text, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.wf_pull_responses(text, text) to anon, authenticated;
