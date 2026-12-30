-- Tighten published school content visibility to individual learner assignments.
begin;

drop policy if exists content_versions_read_published_or_admin on public.content_versions;
create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated using (
 private.is_platform_admin()
 or (status='published' and coalesce(notes,'') not like 'School-scoped practice content; school_id=%')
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
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%')
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null
   and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   where a.learner_user_id=(select auth.uid()) and exists(select 1 from public.schools s where s.id=a.school_id and s.status='active')
   and exists(select 1 from public.school_memberships sm where sm.school_id=a.school_id
     and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active') and tq.question_id=question_media.question_id)
);
commit;


-- RLS policies are permissive by default and combine with OR. Existing published
-- read policies therefore can still expose school-owned rows despite the
-- assignment-aware policy above. Add restrictive tenant/lifecycle guards so
-- every permissive SELECT policy must also satisfy these conditions.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.schools s
   join public.school_test_learner_assignments a on a.school_id=s.id
   join public.school_memberships sm on sm.school_id=s.id
   where s.id=test_templates.school_id and s.status='active'
     and a.test_template_id=test_templates.id and a.learner_user_id=(select auth.uid())
     and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active')
);

-- Apply the same lifecycle/assignment boundary to every related content table.
-- Central published Ekhaya tests (school_id IS NULL) may remain visible to
-- learners. School-owned tests and their content are private until the exact
-- learner has an active assignment in an active school.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.test_template_id=test_templates.id
     and a.school_id=test_templates.school_id
     and a.learner_user_id=(select auth.uid())
     and test_templates.status='published')
);

-- Central published versions stay visible; school-owned versions require
-- school management privileges or a learner's active individual assignment.
drop policy if exists school_content_versions_lifecycle_assignment_guard on public.content_versions;
create policy school_content_versions_lifecycle_assignment_guard on public.content_versions
as restrictive for select to authenticated using (
 coalesce(notes,'') not like 'School-scoped practice content; school_id=%'
 or private.is_platform_admin()
 or exists(select 1 from public.schools s
   where notes='School-scoped practice content; school_id='||s.id::text
     and private.can_manage_school(s.id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_templates tt on tt.id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid())
     and a.school_id=tt.school_id
     and tt.content_version_id=content_versions.id and tt.status='published')
);

drop policy if exists school_questions_lifecycle_assignment_guard on public.questions;
create policy school_questions_lifecycle_assignment_guard on public.questions
as restrictive for select to authenticated using (
 (school_id is null and exists(select 1 from public.content_versions v
   where v.id=questions.content_version_id
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%'))
 or private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.test_templates tt on tt.id=a.test_template_id and tt.status='published'
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id
     and tt.school_id=questions.school_id and tt.content_version_id=questions.content_version_id)
);

drop policy if exists school_question_options_lifecycle_assignment_guard on public.question_options;
create policy school_question_options_lifecycle_assignment_guard on public.question_options
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.school_id is null
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%')
 or exists(select 1 from public.questions q where q.id=question_options.question_id
   and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.test_templates tt on tt.id=a.test_template_id and tt.status='published'
   join public.questions q on q.id=tq.question_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid())
     and q.id=question_options.question_id and tt.school_id=q.school_id
     and tt.content_version_id=q.content_version_id)
);

drop policy if exists school_question_media_lifecycle_assignment_guard on public.question_media;
create policy school_question_media_lifecycle_assignment_guard on public.question_media
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.school_id is null
     and coalesce(v.notes,'') not like 'School-scoped practice content; school_id=%')
 or exists(select 1 from public.questions q where q.id=question_media.question_id
   and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.test_templates tt on tt.id=a.test_template_id and tt.status='published'
   join public.questions q on q.id=tq.question_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid())
     and q.id=question_media.question_id and tt.school_id=q.school_id
     and tt.content_version_id=q.content_version_id)
);

-- Direct REST/table assignment inserts must enforce active school lifecycle too;
-- the SECURITY DEFINER RPC is not the only possible write route.
drop policy if exists school_test_learner_assignments_insert_manager on public.school_test_learner_assignments;
create policy school_test_learner_assignments_insert_manager on public.school_test_learner_assignments
for insert to authenticated with check (
 (private.can_manage_school(school_id) or private.is_platform_admin())
 and assigned_by=(select auth.uid())
 and exists(select 1 from public.schools s where s.id=school_id and s.status='active')
 and exists(select 1 from public.school_memberships sm where sm.school_id=school_id
   and sm.user_id=learner_user_id and sm.role='learner' and sm.status='active')
 and exists(select 1 from public.test_templates tt where tt.id=test_template_id
   and tt.school_id=school_id and tt.status='published')
);
