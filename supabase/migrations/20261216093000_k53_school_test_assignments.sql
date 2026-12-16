-- Assign centrally published K53 tests to individual driving-school workspaces.
begin;
create table if not exists public.school_test_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  test_template_id uuid not null references public.test_templates(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, test_template_id)
);

create index if not exists school_test_templates_school_idx on public.school_test_templates(school_id);
create index if not exists school_test_templates_template_idx on public.school_test_templates(test_template_id);
alter table public.school_test_templates enable row level security;

drop policy if exists school_test_templates_select_member on public.school_test_templates;
create policy school_test_templates_select_member on public.school_test_templates
for select to authenticated
using (
  private.is_platform_admin()
  or private.can_manage_school(school_id)
  or exists (
    select 1 from public.school_memberships sm
    where sm.school_id=school_test_templates.school_id
      and sm.user_id=(select auth.uid())
      and sm.status='active'
  )
);

drop policy if exists school_test_templates_insert_manager on public.school_test_templates;
create policy school_test_templates_insert_manager on public.school_test_templates
for insert to authenticated
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and assigned_by=(select auth.uid())
  and exists (
    select 1 from public.test_templates tt
    join public.content_versions cv on cv.id=tt.content_version_id
    where tt.id=test_template_id and tt.status='published' and cv.status='published'
  )
);

drop policy if exists school_test_templates_delete_manager on public.school_test_templates;
create policy school_test_templates_delete_manager on public.school_test_templates
for delete to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin());

create or replace function public.k53_start_school_test_session(p_school_id uuid, p_test_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user_id uuid:=auth.uid();
  v_session_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists (
    select 1 from public.schools s
    where s.id=p_school_id and s.status='active'
  ) then raise exception 'This driving school workspace is not active'; end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id=p_school_id and sm.user_id=v_user_id
      and sm.role='learner' and sm.status='active'
  ) then raise exception 'You do not have an active learner membership for this driving school'; end if;
  if not exists (
    select 1 from public.school_test_templates st
    where st.school_id=p_school_id and st.test_template_id=p_test_template_id
  ) then raise exception 'This practice test is not assigned to your driving school'; end if;

  v_session_id:=public.k53_start_test_session(p_test_template_id);
  update public.test_sessions set school_id=p_school_id where id=v_session_id and learner_user_id=v_user_id;
  return v_session_id;
end;
$$;

revoke all on function public.k53_start_school_test_session(uuid,uuid) from public;
grant execute on function public.k53_start_school_test_session(uuid,uuid) to authenticated;


-- Learners who register or sign in through a verified, active school domain are
-- enrolled into that school workspace idempotently. Existing school roles are preserved.
create or replace function public.k53_join_school_by_domain(p_domain text)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user_id uuid:=auth.uid();
  v_school_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select s.id into v_school_id
  from public.school_domains d
  join public.schools s on s.id=d.school_id
  where d.domain=lower(trim(p_domain))
    and d.status='verified'
    and s.status='active'
  limit 1;
  if v_school_id is null then raise exception 'No active school is connected to this verified domain'; end if;

  insert into public.school_memberships(school_id,user_id,role,status)
  values(v_school_id,v_user_id,'learner','active')
  on conflict (school_id,user_id) do nothing;

  return v_school_id;
end;
$$;

revoke all on function public.k53_join_school_by_domain(text) from public;
grant execute on function public.k53_join_school_by_domain(text) to authenticated;

commit;
