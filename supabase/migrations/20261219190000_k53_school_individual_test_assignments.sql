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
grant select, insert, delete on public.school_test_learner_assignments to authenticated;

drop policy if exists school_test_learner_assignments_select on public.school_test_learner_assignments;
create policy school_test_learner_assignments_select on public.school_test_learner_assignments
for select to authenticated
using (
  private.is_platform_admin()
  or private.can_manage_school(school_id)
  or learner_user_id=(select auth.uid())
);

drop policy if exists school_test_learner_assignments_insert_manager on public.school_test_learner_assignments;
create policy school_test_learner_assignments_insert_manager on public.school_test_learner_assignments
for insert to authenticated
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and assigned_by=(select auth.uid())
  and exists (
    select 1 from public.school_memberships sm
    where sm.school_id=school_test_learner_assignments.school_id
      and sm.user_id=school_test_learner_assignments.learner_user_id
      and sm.role='learner' and sm.status='active'
  )
  and exists (
    select 1 from public.school_test_templates st
    join public.test_templates tt on tt.id=st.test_template_id
    where st.school_id=school_test_learner_assignments.school_id
      and st.test_template_id=school_test_learner_assignments.test_template_id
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
    select 1 from public.school_test_templates st
    join public.test_templates tt on tt.id=st.test_template_id
    where st.school_id=p_school_id and st.test_template_id=p_test_template_id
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
  if not exists(select 1 from public.school_test_learner_assignments a
    where a.school_id=p_school_id and a.test_template_id=p_test_template_id
      and a.learner_user_id=v_user_id)
    then raise exception 'This practice test has not been assigned to you'; end if;
  v_session_id:=public.k53_start_test_session(p_test_template_id);
  update public.test_sessions set school_id=p_school_id where id=v_session_id and learner_user_id=v_user_id;
  return v_session_id;
end;
$$;
revoke all on function public.k53_start_school_test_session(uuid,uuid) from public,anon;
grant execute on function public.k53_start_school_test_session(uuid,uuid) to authenticated;
commit;
