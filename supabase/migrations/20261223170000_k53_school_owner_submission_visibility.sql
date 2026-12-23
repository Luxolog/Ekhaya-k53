-- Allow authenticated school managers to view results for their own school.
-- Resolve session tenant and manager membership inside a SECURITY DEFINER helper
-- so learner-facing RLS on test_sessions/school_memberships cannot hide the join.
-- Tenant authorization remains bound to the server-stamped session school_id.
begin;

create or replace function private.k53_school_manager_can_view_submission(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path=''
as $function$
  select exists (
    select 1
    from public.test_sessions s
    join public.school_memberships m
      on m.school_id = s.school_id
     and m.user_id = (select auth.uid())
     and m.role in ('school_owner','school_admin')
     and m.status = 'active'
    where s.id = p_session_id
      and s.school_id is not null
  );
$function$;

revoke all on function private.k53_school_manager_can_view_submission(uuid) from public, anon;
grant execute on function private.k53_school_manager_can_view_submission(uuid) to authenticated;

drop policy if exists test_submissions_select_learner_school_manager_admin
  on public.test_submissions;

create policy test_submissions_select_learner_school_manager_admin
on public.test_submissions
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or private.is_platform_admin()
  or private.k53_school_manager_can_view_submission(session_id)
);

commit;
