-- Instructor-to-learner assignments and scoped instructor access.
begin;

create table if not exists public.school_instructor_learners (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 instructor_user_id uuid not null references auth.users(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 assigned_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(school_id,instructor_user_id,learner_user_id),
 check(instructor_user_id<>learner_user_id)
);
create index if not exists school_instructor_learners_instructor_idx
 on public.school_instructor_learners(school_id,instructor_user_id);
create index if not exists school_instructor_learners_learner_idx
 on public.school_instructor_learners(school_id,learner_user_id);
alter table public.school_instructor_learners enable row level security;

drop policy if exists school_instructor_learners_read on public.school_instructor_learners;
create policy school_instructor_learners_read on public.school_instructor_learners
for select to authenticated using (
 private.is_platform_admin()
 or private.can_manage_school(school_id)
 or instructor_user_id=(select auth.uid())
);
drop policy if exists school_instructor_learners_manage on public.school_instructor_learners;
create policy school_instructor_learners_manage on public.school_instructor_learners
for all to authenticated
using(private.can_manage_school(school_id) or private.is_platform_admin())
with check(
 (private.can_manage_school(school_id) or private.is_platform_admin())
 and assigned_by=(select auth.uid())
 and exists(select 1 from public.school_memberships m
   where m.school_id=school_instructor_learners.school_id and m.user_id=instructor_user_id
   and m.role='instructor' and m.status='active')
 and exists(select 1 from public.school_memberships m
   where m.school_id=school_instructor_learners.school_id and m.user_id=learner_user_id
   and m.role='learner' and m.status='active')
);


-- Instructors can read only submissions from learners assigned to them.
drop policy if exists submissions_select_learner_school_or_admin on public.test_submissions;
create policy submissions_select_learner_school_or_admin on public.test_submissions
for select to authenticated
using (
 learner_user_id=(select auth.uid())
 or private.is_platform_admin()
 or exists (
  select 1 from public.test_sessions s
  where s.id=test_submissions.session_id and s.school_id is not null
   and private.can_manage_school(s.school_id)
 )
 or exists (
  select 1 from public.test_sessions s
  join public.school_instructor_learners il
   on il.school_id=s.school_id and il.learner_user_id=test_submissions.learner_user_id
  where s.id=test_submissions.session_id and il.instructor_user_id=(select auth.uid())
 )
);

commit;

