-- Enforce individual learner assignment on school-linked test template reads.
-- PostgreSQL permissive SELECT policies combine with OR, so a separate
-- restrictive guard is required to constrain any legacy published-read policy.
begin;

drop policy if exists school_test_templates_lifecycle_assignment_guard on public.test_templates;
create policy school_test_templates_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
  (school_id is null and status='published')
  or private.is_platform_admin()
  or (school_id is not null and private.can_manage_school(school_id))
  or exists (
    select 1
    from public.school_test_learner_assignments assignment
    join public.schools school
      on school.id=assignment.school_id
      and school.status='active'
    join public.school_memberships membership
      on membership.school_id=school.id
      and membership.user_id=assignment.learner_user_id
      and membership.role='learner'
      and membership.status='active'
    where assignment.learner_user_id=(select auth.uid())
      and assignment.test_template_id=test_templates.id
      and (
        test_templates.school_id=assignment.school_id
        or (
          test_templates.school_id is null
          and exists (
            select 1
            from public.school_test_templates distribution
            where distribution.school_id=assignment.school_id
              and distribution.test_template_id=test_templates.id
          )
        )
      )
      and test_templates.status='published'
  )
);

commit;
