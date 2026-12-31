-- Avoid repeated nested RLS joins in learner question reads.
-- A SECURITY DEFINER predicate performs the assignment check against the base tables
-- without recursively invoking their SELECT policies; it returns only a boolean.
begin;

create or replace function private.k53_learner_can_read_assigned_question(p_question_id uuid)
returns boolean
language sql
stable
security definer
set search_path=''
as $function$
  select exists (
    select 1
    from public.school_test_learner_assignments assignment
    join public.test_template_questions tq
      on tq.test_template_id=assignment.test_template_id
      and tq.question_id=p_question_id
    join public.test_templates tt
      on tt.id=assignment.test_template_id
      and tt.status='published'
    join public.schools school
      on school.id=assignment.school_id
      and school.status='active'
    join public.school_memberships membership
      on membership.school_id=school.id
      and membership.user_id=assignment.learner_user_id
      and membership.role='learner'
      and membership.status='active'
    join public.questions question
      on question.id=tq.question_id
      and question.content_version_id=tt.content_version_id
    where assignment.learner_user_id=(select auth.uid())
      and (
        tt.school_id=assignment.school_id
        or (
          tt.school_id is null
          and exists (
            select 1 from public.school_test_templates distribution
            where distribution.school_id=assignment.school_id
              and distribution.test_template_id=tt.id
          )
        )
      )
  );
$function$;

revoke all on function private.k53_learner_can_read_assigned_question(uuid) from public, anon;
grant execute on function private.k53_learner_can_read_assigned_question(uuid) to authenticated;

drop policy if exists school_questions_lifecycle_assignment_guard on public.questions;
create policy school_questions_lifecycle_assignment_guard on public.questions
as restrictive for select to authenticated using (
  (school_id is null and exists (
    select 1 from public.content_versions version
    where version.id=questions.content_version_id
      and coalesce(version.notes,'') not like 'School-scoped practice content; school_id=%'
  ))
  or private.is_platform_admin()
  or (school_id is not null and private.can_manage_school(school_id))
  or private.k53_learner_can_read_assigned_question(id)
);

drop policy if exists school_question_options_lifecycle_assignment_guard on public.question_options;
create policy school_question_options_lifecycle_assignment_guard on public.question_options
as restrictive for select to authenticated using (
  private.is_platform_admin()
  or exists (
    select 1 from public.questions question
    join public.content_versions version on version.id=question.content_version_id
    where question.id=question_options.question_id
      and question.school_id is null
      and coalesce(version.notes,'') not like 'School-scoped practice content; school_id=%'
  )
  or exists (
    select 1 from public.questions question
    where question.id=question_options.question_id
      and question.school_id is not null
      and private.can_manage_school(question.school_id)
  )
  or private.k53_learner_can_read_assigned_question(question_id)
);

drop policy if exists school_question_media_lifecycle_assignment_guard on public.question_media;
create policy school_question_media_lifecycle_assignment_guard on public.question_media
as restrictive for select to authenticated using (
  private.is_platform_admin()
  or exists (
    select 1 from public.questions question
    join public.content_versions version on version.id=question.content_version_id
    where question.id=question_media.question_id
      and question.school_id is null
      and coalesce(version.notes,'') not like 'School-scoped practice content; school_id=%'
  )
  or exists (
    select 1 from public.questions question
    where question.id=question_media.question_id
      and question.school_id is not null
      and private.can_manage_school(question.school_id)
  )
  or private.k53_learner_can_read_assigned_question(question_id)
);

commit;
