-- Allow authenticated school managers to view results for their own school.
-- A SECURITY DEFINER helper reads the session's tenant id without depending on
-- the learner-facing test_sessions SELECT policy, which intentionally hides it.
-- Learners retain access to their own submission; platform admins retain global access.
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
    where s.id = p_session_id
      and s.school_id is not null
      and private.can_manage_school(s.school_id)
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
