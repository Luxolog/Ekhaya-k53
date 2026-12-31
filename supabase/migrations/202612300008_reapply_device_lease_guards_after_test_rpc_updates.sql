begin;


-- Restore the school authorization and school-stamped session logic inside the
-- latest independent-test implementation, beneath the device-lease wrapper.
create or replace function public.k53_start_test_session_school_hardened(p_test_template_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $start$
declare
  v_user_id uuid:=auth.uid();
  v_template public.test_templates%rowtype;
  v_entitlement public.learner_entitlements%rowtype;
  v_session_id uuid;
  v_linked integer;
  v_valid integer;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_template from public.test_templates
    where id=p_test_template_id and status='published';
  if not found then raise exception 'Test is unavailable'; end if;

  if v_template.school_id is not null then
    if not exists(select 1 from public.schools s where s.id=v_template.school_id and s.status='active') then
      raise exception 'This driving school workspace is not active';
    end if;
    if not exists(select 1 from public.school_memberships sm where sm.school_id=v_template.school_id
      and sm.user_id=v_user_id and sm.role='learner' and sm.status='active') then
      raise exception 'You do not have an active learner membership for this driving school';
    end if;
    if not exists(select 1 from public.school_test_learner_assignments a
      where a.school_id=v_template.school_id and a.test_template_id=v_template.id
        and a.learner_user_id=v_user_id) then
      raise exception 'This practice test has not been assigned to you'; end if;
  elsif exists(select 1 from public.school_test_templates st where st.test_template_id=v_template.id) then
    if not exists(select 1 from public.school_test_templates st
      join public.schools s on s.id=st.school_id and s.status='active'
      join public.school_memberships sm on sm.school_id=s.id and sm.user_id=v_user_id
        and sm.role='learner' and sm.status='active'
      join public.school_test_learner_assignments a on a.school_id=s.id
        and a.test_template_id=v_template.id and a.learner_user_id=v_user_id
      where st.test_template_id=v_template.id) then
      raise exception 'This central test is not assigned to an active school learner'; end if;
    select s.id into v_template.school_id from public.school_test_templates st
      join public.schools s on s.id=st.school_id and s.status='active'
      join public.school_memberships sm on sm.school_id=s.id and sm.user_id=v_user_id
        and sm.role='learner' and sm.status='active'
      join public.school_test_learner_assignments a on a.school_id=s.id
        and a.test_template_id=v_template.id and a.learner_user_id=v_user_id
      where st.test_template_id=v_template.id order by s.id limit 1;
  end if;

  if v_template.content_version_id is not null then
    if not exists(select 1 from public.content_versions v where v.id=v_template.content_version_id and v.status='published') then
      raise exception 'Test content is not published'; end if;
    if not exists(select 1 from public.test_template_questions tq join public.questions q on q.id=tq.question_id
      where tq.test_template_id=v_template.id and q.status='approved' and q.content_version_id=v_template.content_version_id) then
      raise exception 'Test does not contain approved questions'; end if;
  else
    select count(*) into v_linked from public.test_template_questions tq where tq.test_template_id=v_template.id;
    select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id
      where tq.test_template_id=v_template.id and q.status='approved'
        and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1;
    if v_linked=0 or v_linked<>v_valid then raise exception 'Independent test has missing, unapproved, or unverified questions'; end if;
  end if;

  select * into v_entitlement from public.learner_entitlements where user_id=v_user_id for update;
  if not found then insert into public.learner_entitlements(user_id) values(v_user_id) returning * into v_entitlement; end if;
  if v_entitlement.plan_code='free' then
    if v_entitlement.free_tests_used>=v_entitlement.free_tests_granted then raise exception 'Free test allowance used. Choose a plan to continue.' using errcode='P0001'; end if;
  elsif v_entitlement.plan_code='premium' then
    if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null
      or v_entitlement.billing_period_end<=now() or v_entitlement.paid_tests_quota is null
      or v_entitlement.paid_tests_used>=v_entitlement.paid_tests_quota then
      raise exception 'No active Premium test allowance is available.' using errcode='P0001'; end if;
  elsif v_entitlement.plan_code='premium_plus' then
    if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null
      or v_entitlement.billing_period_end<=now() then raise exception 'Premium Plus subscription is not active.' using errcode='P0001'; end if;
  else raise exception 'No valid test entitlement is available'; end if;

  insert into public.test_sessions(learner_user_id,test_template_id,content_version_id,school_id,status,started_at,expires_at)
  values(v_user_id,v_template.id,v_template.content_version_id,v_template.school_id,'in_progress',now(),now()+make_interval(mins=>v_template.duration_minutes))
  returning id into v_session_id;
  return v_session_id;
end;
$start$;

-- Preserve the previous unchecked body for audit/rollback, then free the
-- canonical unchecked function name before promoting the hardened implementation.
alter function public.k53_start_test_session_unchecked(uuid)
  rename to k53_start_test_session_pre_school_unchecked;
alter function public.k53_start_test_session(uuid)
  rename to k53_start_test_session_legacy_unchecked;
alter function public.k53_start_test_session_school_hardened(uuid)
  rename to k53_start_test_session_unchecked;

-- Reapply the device-lease guard after later migrations replaced the exposed
-- start/submit RPC bodies. Keep the latest business logic behind guarded entrypoints.
create or replace function public.k53_start_test_session(p_test_template_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
begin
  if not private.k53_current_device_session_valid() then
    raise exception 'This device session is no longer authorized. Sign in again on this device.' using errcode='28000';
  end if;
  return public.k53_start_test_session_unchecked(p_test_template_id);
end;
$$;

alter function public.k53_submit_test_unchecked(uuid,jsonb)
  rename to k53_submit_test_legacy_unchecked;
alter function public.k53_submit_test(uuid,jsonb)
  rename to k53_submit_test_unchecked;

create or replace function public.k53_submit_test(p_session_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
  if not private.k53_current_device_session_valid() then
    raise exception 'This device session is no longer authorized. Sign in again on this device.';
  end if;
  return public.k53_submit_test_unchecked(p_session_id,p_answers);
end;
$$;

revoke all on function public.k53_start_test_session_unchecked(uuid) from public,anon,authenticated;
revoke all on function public.k53_submit_test_unchecked(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.k53_start_test_session(uuid) from public,anon;
revoke all on function public.k53_submit_test(uuid,jsonb) from public,anon;
grant execute on function public.k53_start_test_session(uuid) to authenticated;
grant execute on function public.k53_submit_test(uuid,jsonb) to authenticated;

commit;
