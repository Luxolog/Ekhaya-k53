-- Central tests remain public practice content unless a school distributes them.
-- Once a central test is attached to a school, its school library visibility is
-- restricted to that school's staff and individually assigned active learners.
begin;

drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
  private.is_platform_admin()
  or (
    school_id is null
    and not exists (
      select 1 from public.school_test_templates distribution
      where distribution.test_template_id=test_templates.id
    )
  )
  or (
    school_id is not null
    and private.can_manage_school(school_id)
  )
  or exists (
    select 1
    from public.school_test_templates distribution
    join public.schools school on school.id=distribution.school_id and school.status='active'
    join public.school_memberships membership on membership.school_id=school.id
      and membership.user_id=(select auth.uid())
      and membership.role in ('school_owner','school_admin','instructor')
      and membership.status='active'
    where distribution.test_template_id=test_templates.id
  )
  or exists (
    select 1
    from public.school_test_templates distribution
    join public.school_test_learner_assignments assignment
      on assignment.school_id=distribution.school_id
      and assignment.test_template_id=distribution.test_template_id
    join public.schools school on school.id=assignment.school_id and school.status='active'
    join public.school_memberships membership on membership.school_id=school.id
      and membership.user_id=assignment.learner_user_id
      and membership.role='learner' and membership.status='active'
    where distribution.test_template_id=test_templates.id
      and assignment.learner_user_id=(select auth.uid())
      and test_templates.status='published'
  )
);
commit;
