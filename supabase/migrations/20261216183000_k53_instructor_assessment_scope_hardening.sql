-- Restrict instructor assessment visibility to explicitly assigned learners.
-- School managers and platform administrators retain their school-wide access.
-- Force the policy to a restrictive baseline too: permissive policies are ORed,
-- so this assignment rule must be ANDed with every applicable SELECT policy.
begin;

drop policy if exists sessions_instructor_assignment_guard on public.test_sessions;
create policy sessions_instructor_assignment_guard on public.test_sessions
as restrictive
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or private.is_platform_admin()
  or (
    school_id is not null
    and private.can_manage_school(school_id)
  )
  or exists (
    select 1
    from public.school_instructor_learners il
    where il.school_id = test_sessions.school_id
      and il.learner_user_id = test_sessions.learner_user_id
      and il.instructor_user_id = (select auth.uid())
  )
);

drop policy if exists sessions_select_learner_school_or_admin on public.test_sessions;
create policy sessions_select_learner_school_or_admin on public.test_sessions
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or private.is_platform_admin()
  or (
    school_id is not null
    and private.can_manage_school(school_id)
  )
  or exists (
    select 1
    from public.school_instructor_learners il
    where il.school_id = test_sessions.school_id
      and il.learner_user_id = test_sessions.learner_user_id
      and il.instructor_user_id = (select auth.uid())
  )
);

drop policy if exists answers_select_learner_school_or_admin on public.test_answers;
create policy answers_select_learner_school_or_admin on public.test_answers
for select to authenticated
using (
  exists (
    select 1
    from public.test_sessions s
    where s.id = test_answers.session_id
      and (
        s.learner_user_id = (select auth.uid())
        or private.is_platform_admin()
        or (
          s.school_id is not null
          and private.can_manage_school(s.school_id)
        )
        or exists (
          select 1
          from public.school_instructor_learners il
          where il.school_id = s.school_id
            and il.learner_user_id = s.learner_user_id
            and il.instructor_user_id = (select auth.uid())
        )
      )
  )
);

commit;
