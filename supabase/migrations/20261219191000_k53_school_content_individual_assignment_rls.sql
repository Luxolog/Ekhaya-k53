-- Tighten published school content visibility to individual learner assignments.
begin;

create or replace function private.k53_content_version_has_school_links(p_version_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(select 1 from public.test_templates tt where tt.school_id is not null and tt.content_version_id=p_version_id)
    or exists(select 1 from public.questions q join public.test_template_questions tq on tq.question_id=q.id
      join public.test_templates tt on tt.id=tq.test_template_id
      where q.content_version_id=p_version_id and tt.school_id is not null);
$$;
revoke all on function private.k53_content_version_has_school_links(uuid) from public, anon;
grant execute on function private.k53_content_version_has_school_links(uuid) to authenticated;

drop policy if exists content_versions_read_published_or_admin on public.content_versions;
create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated using (
 private.is_platform_admin()
 or (status='published' and coalesce(notes,'') not like 'School-scoped practice content; school_id=%'
   and not private.k53_content_version_has_school_links(content_versions.id))
 or exists(select 1 from public.schools s where notes='School-scoped practice content; school_id='||s.id::text
   and private.can_manage_school(s.id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_templates tt on tt.id=a.test_template_id
   where a.learner_user_id=(select auth.uid()) and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
   and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
     and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active') and tt.content_version_id=content_versions.id and tt.status='published')
);

drop policy if exists questions_read_published_or_admin on public.questions;
create policy questions_read_published_or_admin on public.questions
for select to authenticated using (
 private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or (school_id is null and status='approved' and exists(select 1 from public.content_versions v
   where v.id=questions.content_version_id and v.status='published'
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%'))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   where a.learner_user_id=(select auth.uid()) and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
   and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
     and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active') and tq.question_id=questions.id)
);

drop policy if exists test_templates_read_published_or_admin on public.test_templates;
create policy test_templates_read_published_or_admin on public.test_templates
for select to authenticated using (
 private.is_platform_admin()
 or (school_id is null and status='published')
 or (school_id is not null and private.can_manage_school(school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   where a.test_template_id=test_templates.id and a.learner_user_id=(select auth.uid())
     and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
     and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
       and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'))
);

drop policy if exists question_options_read_published_or_admin on public.question_options;
create policy question_options_read_published_or_admin on public.question_options
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.status='approved' and v.status='published' and q.school_id is null
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%')
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null
   and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   where a.learner_user_id=(select auth.uid()) and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
   and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
     and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active') and tq.question_id=question_options.question_id)
);

drop policy if exists question_media_read_published_or_admin on public.question_media;
create policy question_media_read_published_or_admin on public.question_media
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.status='approved' and v.status='published' and q.school_id is null
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%'
     and not private.k53_content_version_has_school_links(v.id))
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null
   and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   where a.learner_user_id=(select auth.uid()) and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
   and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
     and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active') and tq.question_id=question_media.question_id)
);
commit;
