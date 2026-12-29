-- Atomically publish a school-owned draft, link it to the school test library,
-- and assign it to the requested active learners. Any failure rolls back all steps.
begin;

create or replace function public.k53_school_publish_test_and_assign_learners(
  p_school_id uuid,
  p_test_template_id uuid,
  p_learner_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_learner_id uuid;
begin
  if auth.uid() is null or not private.can_manage_school(p_school_id) then
    raise exception 'Active school manager access required' using errcode='42501';
  end if;

  if p_learner_user_ids is null then
    raise exception 'Select at least one learner before publishing';
  end if;

  if cardinality(p_learner_user_ids) <> (
    select count(distinct learner_id)
    from unnest(p_learner_user_ids) as selected(learner_id)
  ) then
    raise exception 'Duplicate learner selections are not allowed';
  end if;

  -- This validates the draft's school content/question ownership and publishes it.
  -- PostgreSQL runs this function in one transaction, so later failures undo this update.
  perform public.k53_school_publish_test(p_school_id,p_test_template_id);

  insert into public.school_test_templates(school_id,test_template_id,assigned_by)
  values(p_school_id,p_test_template_id,auth.uid())
  on conflict(school_id,test_template_id) do nothing;

  -- Assignment RPC validates active school, published test and active learner membership.
  foreach v_learner_id in array p_learner_user_ids loop
    perform public.k53_school_assign_test_to_learner(
      p_school_id,p_test_template_id,v_learner_id
    );
  end loop;
end;
$function$;

revoke all on function public.k53_school_publish_test_and_assign_learners(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.k53_school_publish_test_and_assign_learners(uuid,uuid,uuid[]) to authenticated;

commit;
