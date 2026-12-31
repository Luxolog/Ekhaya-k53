-- Publish a school assessment, register its school distribution, and assign learners
-- in one transaction. Any validation or assignment failure rolls the entire operation back.
begin;

create or replace function public.k53_school_publish_and_assign_test(
 p_school_id uuid,
 p_test_template_id uuid,
 p_learner_user_ids uuid[]
) returns void
language plpgsql security definer set search_path=''
as $$
declare v_user_id uuid:=auth.uid(); v_learner_id uuid;
begin
 if v_user_id is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if p_learner_user_ids is null or cardinality(p_learner_user_ids)<1 then
   raise exception 'Select at least one active learner before publishing';
 end if;
 if cardinality(p_learner_user_ids)<>(select count(distinct x) from unnest(p_learner_user_ids) x) then
   raise exception 'Duplicate learner selections are not allowed';
 end if;

 -- This validates school ownership, content version, answer keys, and the 1–70 limit.
 perform public.k53_school_publish_test(p_school_id,p_test_template_id);

 insert into public.school_test_templates(school_id,test_template_id,assigned_by)
 values(p_school_id,p_test_template_id,v_user_id)
 on conflict(school_id,test_template_id) do update set assigned_by=excluded.assigned_by;

 foreach v_learner_id in array p_learner_user_ids loop
   perform public.k53_school_assign_test_to_learner(p_school_id,p_test_template_id,v_learner_id);
 end loop;
end;
$$;

revoke all on function public.k53_school_publish_and_assign_test(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.k53_school_publish_and_assign_test(uuid,uuid,uuid[]) to authenticated;

commit;
