-- Enforce learner assignment even when callers invoke the existing generic start RPC directly.
-- Migration syntax fix: use a complete dollar-quoted PL/pgSQL body.
-- School-owned tests must not be startable by an unassigned learner through the legacy entry point.
create or replace function public.k53_start_test_session(p_test_template_id uuid)
returns uuid
language plpgsql security definer set search_path=''
as $$
 declare
 v_user_id uuid:=auth.uid();
 v_template public.test_templates%rowtype;
 v_entitlement public.learner_entitlements%rowtype;
 v_session_id uuid;
 v_is_school_test boolean:=false;
begin
 if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_template from public.test_templates where id=p_test_template_id and status='published';
 if not found then raise exception 'Test is unavailable'; end if;
 if v_template.school_id is not null then
   v_is_school_test:=true;
   if not exists(select 1 from public.schools s where s.id=v_template.school_id and s.status='active') then
     raise exception 'This driving school workspace is not active';
   end if;
   if not exists(select 1 from public.school_memberships sm where sm.school_id=v_template.school_id
     and sm.user_id=v_user_id and sm.role='learner' and sm.status='active') then
     raise exception 'You do not have an active learner membership for this driving school';
   end if;
   if not exists(select 1 from public.school_test_learner_assignments a
     where a.school_id=v_template.school_id and a.test_template_id=v_template.id
       and a.learner_user_id=v_user_id) then
     raise exception 'This practice test has not been assigned to you';
   end if;
 end if;
 if not exists(select 1 from public.content_versions v where v.id=v_template.content_version_id and v.status='published') then raise exception 'Test content is not published'; end if;
 if not exists(select 1 from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=v_template.id and q.status='approved' and q.content_version_id=v_template.content_version_id) then raise exception 'Test does not contain approved questions'; end if;
 if v_is_school_test and not exists(select 1 from public.school_test_learner_assignments a
   where a.school_id=v_template.school_id and a.test_template_id=v_template.id and a.learner_user_id=v_user_id) then
   raise exception 'This practice test has not been assigned to you';
 end if;
 select * into v_entitlement from public.learner_entitlements where user_id=v_user_id for update;
 if not found then insert into public.learner_entitlements(user_id) values(v_user_id) returning * into v_entitlement; end if;
 if v_entitlement.plan_code='free' then
   if v_entitlement.free_tests_used>=v_entitlement.free_tests_granted then raise exception 'Free test allowance used. Choose a plan to continue.'; end if;
 elsif v_entitlement.plan_code='premium' then
   if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null or v_entitlement.billing_period_end<=now() or v_entitlement.paid_tests_quota is null or v_entitlement.paid_tests_used>=v_entitlement.paid_tests_quota then raise exception 'No active Premium test allowance is available.'; end if;
 elsif v_entitlement.plan_code='premium_plus' then
   if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null or v_entitlement.billing_period_end<=now() then raise exception 'Premium Plus subscription is not active.'; end if;
 else raise exception 'No valid test entitlement is available'; end if;
 insert into public.test_sessions(learner_user_id,test_template_id,content_version_id,school_id,status,started_at,expires_at)
 values(v_user_id,v_template.id,v_template.content_version_id,v_template.school_id,'in_progress',now(),now()+make_interval(mins=>v_template.duration_minutes))
 returning id into v_session_id;
 return v_session_id;
end;
$$;
revoke all on function public.k53_start_test_session(uuid) from public,anon;
grant execute on function public.k53_start_test_session(uuid) to authenticated;

-- Add learner-level assignment controls for school-authored practice tests.
-- A school-wide publish/assignment does not automatically grant every learner access.
begin;

create table if not exists public.school_test_learner_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  test_template_id uuid not null references public.test_templates(id) on delete cascade,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  unique (school_id,test_template_id,learner_user_id)
);
create index if not exists school_test_learner_assignments_learner_idx
  on public.school_test_learner_assignments(learner_user_id,school_id);
alter table public.school_test_learner_assignments enable row level security;
-- Supabase table privileges permit access attempts; row-level policies above/below
-- remain the tenant boundary for each authenticated operation.
-- Learners and managers may read their scoped assignments; managers may create
-- or revoke assignments only through the security-definer RPCs below.
grant select on public.school_test_learner_assignments to authenticated;
revoke insert, delete, update, truncate, references, trigger on public.school_test_learner_assignments from authenticated;

drop policy if exists school_test_learner_assignments_select on public.school_test_learner_assignments;
create policy school_test_learner_assignments_select on public.school_test_learner_assignments
for select to authenticated
using (
  private.is_platform_admin()
  or private.can_manage_school(school_id)
  or (
    learner_user_id=(select auth.uid())
    and exists (
      select 1 from public.schools s
      where s.id=school_test_learner_assignments.school_id and s.status='active'
    )
    and exists (
      select 1 from public.school_memberships sm
      where sm.school_id=school_test_learner_assignments.school_id
        and sm.user_id=(select auth.uid())
        and sm.role='learner' and sm.status='active'
    )
  )
);

drop policy if exists school_test_learner_assignments_insert_manager on public.school_test_learner_assignments;
create policy school_test_learner_assignments_insert_manager on public.school_test_learner_assignments
for insert to authenticated
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and assigned_by=(select auth.uid())
  and exists (
    select 1 from public.schools s
    where s.id=school_test_learner_assignments.school_id and s.status='active'
  )
  and exists (
    select 1 from public.school_memberships sm
    where sm.school_id=school_test_learner_assignments.school_id
      and sm.user_id=school_test_learner_assignments.learner_user_id
      and sm.role='learner' and sm.status='active'
  )
  and exists (
    select 1 from public.test_templates tt
    where tt.school_id=school_test_learner_assignments.school_id
      and tt.id=school_test_learner_assignments.test_template_id
      and tt.status='published'
  )
);

drop policy if exists school_test_learner_assignments_delete_manager on public.school_test_learner_assignments;
create policy school_test_learner_assignments_delete_manager on public.school_test_learner_assignments
for delete to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin());

create or replace function public.k53_school_assign_test_to_learner(
  p_school_id uuid,p_test_template_id uuid,p_learner_user_id uuid
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not private.can_manage_school(p_school_id) then
    raise exception 'Active school manager access required' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.schools s where s.id=p_school_id and s.status='active'
  ) then raise exception 'School is not active'; end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id=p_school_id and sm.user_id=p_learner_user_id
      and sm.role='learner' and sm.status='active'
  ) then raise exception 'Choose an active learner from this school'; end if;
  if not exists (
    select 1 from public.test_templates tt
    where tt.school_id=p_school_id and tt.id=p_test_template_id
      and tt.status='published'
  ) then raise exception 'Published test is not assigned to this school'; end if;
  insert into public.school_test_learner_assignments
    (school_id,test_template_id,learner_user_id,assigned_by)
  values(p_school_id,p_test_template_id,p_learner_user_id,auth.uid())
  on conflict(school_id,test_template_id,learner_user_id)
  do update set assigned_by=excluded.assigned_by,assigned_at=now()
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.k53_school_assign_test_to_learner(uuid,uuid,uuid) from public,anon;
grant execute on function public.k53_school_assign_test_to_learner(uuid,uuid,uuid) to authenticated;

create or replace function public.k53_start_school_test_session(p_school_id uuid,p_test_template_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_user_id uuid:=auth.uid(); v_session_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.schools s where s.id=p_school_id and s.status='active')
    then raise exception 'This driving school workspace is not active'; end if;
  if not exists(select 1 from public.school_memberships sm where sm.school_id=p_school_id
    and sm.user_id=v_user_id and sm.role='learner' and sm.status='active')
    then raise exception 'You do not have an active learner membership for this driving school'; end if;
  if not exists(select 1 from public.test_templates tt
    where tt.id=p_test_template_id and tt.school_id=p_school_id and tt.status='published')
    then raise exception 'Test does not belong to this active school'; end if;
  if not exists(select 1 from public.school_test_learner_assignments a
    where a.school_id=p_school_id and a.test_template_id=p_test_template_id
      and a.learner_user_id=v_user_id)
    then raise exception 'This practice test has not been assigned to you'; end if;
  -- Generic start is the authoritative atomic path; it stamps the owning school
  -- directly into the session and performs entitlement checks only once.
  v_session_id:=public.k53_start_test_session(p_test_template_id);
  return v_session_id;
end;
$$;
revoke all on function public.k53_start_school_test_session(uuid,uuid) from public,anon;
grant execute on function public.k53_start_school_test_session(uuid,uuid) to authenticated;
commit;
