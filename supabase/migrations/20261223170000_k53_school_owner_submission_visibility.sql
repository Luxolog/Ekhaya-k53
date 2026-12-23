-- Allow authenticated school managers to view results for their own school.
-- Learners retain access to their own submission; platform admins retain global access.
-- The session's server-stamped school_id is the tenant boundary.
begin;

drop policy if exists test_submissions_select_learner_school_manager_admin
  on public.test_submissions;

create policy test_submissions_select_learner_school_manager_admin
on public.test_submissions
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or private.is_platform_admin()
  or exists (
    select 1
    from public.test_sessions s
    where s.id = test_submissions.session_id
      and s.school_id is not null
      and private.can_manage_school(s.school_id)
  )
);

commit;
