-- Repair cross-school assignment policy and permit published Ekhaya central tests to be assigned within a school.
drop policy if exists school_test_learner_assignments_insert_manager on public.school_test_learner_assignments;
create policy school_test_learner_assignments_insert_manager
on public.school_test_learner_assignments for insert to authenticated
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and assigned_by=auth.uid()
  and exists(select 1 from public.schools s where s.id=school_test_learner_assignments.school_id and s.status='active')
  and exists(select 1 from public.school_memberships sm where sm.school_id=school_test_learner_assignments.school_id and sm.user_id=school_test_learner_assignments.learner_user_id and sm.role='learner' and sm.status='active')
  and exists(select 1 from public.test_templates tt join public.school_test_templates st on st.test_template_id=tt.id and st.school_id=school_test_learner_assignments.school_id where tt.id=school_test_learner_assignments.test_template_id and tt.school_id is null and tt.status='published')
);
create or replace function public.k53_school_assign_test_to_learner(p_school_id uuid,p_test_template_id uuid,p_learner_user_id uuid)
returns uuid language plpgsql security definer set search_path='' as $function$
declare v_id uuid;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.schools s where s.id=p_school_id and s.status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.school_memberships sm where sm.school_id=p_school_id and sm.user_id=p_learner_user_id and sm.role='learner' and sm.status='active') then raise exception 'Choose an active learner from this school'; end if;
 if not exists(select 1 from public.test_templates tt where tt.id=p_test_template_id and tt.status='published' and ((tt.school_id=p_school_id) or (tt.school_id is null and exists(select 1 from public.school_test_templates st where st.school_id=p_school_id and st.test_template_id=tt.id)))) then raise exception 'Published test is not assigned to this school'; end if;
 insert into public.school_test_learner_assignments(school_id,test_template_id,learner_user_id,assigned_by) values(p_school_id,p_test_template_id,p_learner_user_id,auth.uid())
 on conflict(school_id,test_template_id,learner_user_id) do update set assigned_by=excluded.assigned_by,assigned_at=now() returning id into v_id;
 return v_id;
end;
$function$;
