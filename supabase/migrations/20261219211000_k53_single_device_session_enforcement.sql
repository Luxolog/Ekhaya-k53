-- One active Supabase auth session per account. A newer password login replaces the
-- registered session; restrictive RLS policies make the prior JWT lose app data access.
begin;

create table if not exists public.k53_active_device_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  auth_session_id uuid not null,
  registered_at timestamptz not null default pg_catalog.now()
);
alter table public.k53_active_device_sessions enable row level security;
revoke all on public.k53_active_device_sessions from public, anon, authenticated;

create or replace function public.k53_register_device_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_claim_session uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required.';
  end if;

  begin
    v_claim_session := (select (auth.jwt() ->> 'session_id')::uuid);
  exception when others then
    v_claim_session := null;
  end;

  if v_claim_session is null or p_session_id is distinct from v_claim_session then
    raise exception 'Session identifier does not match the signed authentication token.';
  end if;

  insert into public.k53_active_device_sessions(user_id,auth_session_id,registered_at)
  values((select auth.uid()),v_claim_session,pg_catalog.now())
  on conflict(user_id) do update
    set auth_session_id=excluded.auth_session_id,registered_at=excluded.registered_at;

  return jsonb_build_object('registered',true,'message','This account is active on this signed-in session only.');
end;
$$;

create or replace function private.k53_current_device_session_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.k53_active_device_sessions a
    where a.user_id=(select auth.uid())
      and a.auth_session_id is distinct from
        nullif((select auth.jwt() ->> 'session_id'),'')::uuid
  );
$$;

revoke all on function public.k53_register_device_session(uuid) from public, anon, authenticated;
grant execute on function public.k53_register_device_session(uuid) to authenticated;
revoke all on function private.k53_current_device_session_allowed() from public, anon;
grant execute on function private.k53_current_device_session_allowed() to authenticated;

-- Restrictive RLS guards retain each table's existing tenant/access policies.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','platform_user_roles','schools','school_memberships','school_invitations',
    'school_domains','school_test_templates','school_instructor_learners',
    'content_categories','content_versions','questions','question_options',
    'question_media','test_templates','test_template_questions',
    'learner_entitlements','test_sessions','test_answers','test_submissions',
    'test_usage_events','platform_audit_events','visual_lessons'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists k53_single_device_guard on public.%I',t);
      execute format('create policy k53_single_device_guard on public.%I as restrictive for all to authenticated using (private.k53_current_device_session_allowed()) with check (private.k53_current_device_session_allowed())',t);
    end if;
  end loop;
end $$;

commit;
