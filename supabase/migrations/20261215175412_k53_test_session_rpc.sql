begin;

create or replace function public.k53_start_test_session(p_test_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_template public.test_templates%rowtype;
  v_entitlement public.learner_entitlements%rowtype;
  v_session_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_template
  from public.test_templates
  where id = p_test_template_id
    and status = 'published';

  if not found then
    raise exception 'Test is unavailable';
  end if;

  if not exists (
    select 1 from public.content_versions v
    where v.id = v_template.content_version_id and v.status = 'published'
  ) then
    raise exception 'Test content is not published';
  end if;

  if not exists (
    select 1
    from public.test_template_questions tq
    join public.questions q on q.id = tq.question_id
    where tq.test_template_id = v_template.id
      and q.status = 'approved'
      and q.content_version_id = v_template.content_version_id
  ) then
    raise exception 'Test does not contain approved questions';
  end if;

  select * into v_entitlement
  from public.learner_entitlements
  where user_id = v_user_id
  for update;

  if not found then
    insert into public.learner_entitlements(user_id)
    values (v_user_id)
    returning * into v_entitlement;
  end if;

  if v_entitlement.plan_code = 'free' then
    if v_entitlement.free_tests_used >= v_entitlement.free_tests_granted then
      raise exception 'Free test allowance used. Choose a plan to continue.' using errcode = 'P0001';
    end if;
  elsif v_entitlement.plan_code = 'premium' then
    if v_entitlement.entitlement_status not in ('active','grace_period')
      or v_entitlement.billing_period_end is null
      or v_entitlement.billing_period_end <= now()
      or v_entitlement.paid_tests_quota is null
      or v_entitlement.paid_tests_used >= v_entitlement.paid_tests_quota then
      raise exception 'No active Premium test allowance is available.' using errcode = 'P0001';
    end if;
  elsif v_entitlement.plan_code = 'premium_plus' then
    if v_entitlement.entitlement_status not in ('active','grace_period')
      or v_entitlement.billing_period_end is null
      or v_entitlement.billing_period_end <= now() then
      raise exception 'Premium Plus subscription is not active.' using errcode = 'P0001';
    end if;
  else
    raise exception 'No valid test entitlement is available';
  end if;

  insert into public.test_sessions(
    learner_user_id, test_template_id, content_version_id,
    status, started_at, expires_at
  )
  values (
    v_user_id, v_template.id, v_template.content_version_id,
    'in_progress', now(), now() + make_interval(mins => v_template.duration_minutes)
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

create or replace function public.k53_submit_test(
  p_session_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.test_sessions%rowtype;
  v_template public.test_templates%rowtype;
  v_entitlement public.learner_entitlements%rowtype;
  v_expected integer;
  v_submitted integer;
  v_correct integer;
  v_score numeric(5,2);
  v_passed boolean;
  v_existing public.test_submissions%rowtype;
  v_plan text;
  v_period_start timestamptz;
  v_period_end timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if jsonb_typeof(p_answers) <> 'array' then
    raise exception 'Answers must be supplied as an array';
  end if;

  select * into v_session
  from public.test_sessions
  where id = p_session_id and learner_user_id = v_user_id
  for update;

  if not found then
    raise exception 'Test session not found';
  end if;

  if v_session.status = 'submitted' then
    select * into v_existing from public.test_submissions where session_id = p_session_id;
    if found then
      return jsonb_build_object(
        'session_id',v_existing.session_id,
        'score_percent',v_existing.score_percent,
        'correct_answers',v_existing.correct_answers,
        'total_questions',v_existing.total_questions,
        'passed',v_existing.passed,
        'completed_at',v_existing.completed_at,
        'already_submitted',true
      );
    end if;
    raise exception 'Submitted session has no result record';
  end if;

  if v_session.status <> 'in_progress' then
    raise exception 'This test session cannot be submitted';
  end if;
  if v_session.expires_at < now() then
    update public.test_sessions set status='expired' where id=p_session_id;
    raise exception 'Test session has expired';
  end if;

  select * into v_template
  from public.test_templates
  where id=v_session.test_template_id;

  select count(*) into v_expected
  from public.test_template_questions tq
  join public.questions q on q.id=tq.question_id
  where tq.test_template_id=v_template.id
    and q.status='approved'
    and q.content_version_id=v_session.content_version_id;

  select count(*) into v_submitted from jsonb_array_elements(p_answers);
  if v_expected=0 or v_submitted<>v_expected then
    raise exception 'Submit an answer for every question in this test';
  end if;

  if exists (
    select 1
    from (
      select (item->>'question_id')::uuid as question_id,
             (item->>'option_id')::uuid as option_id,
             count(*) as occurrences
      from jsonb_array_elements(p_answers) item
      group by 1,2
    ) a
    where a.occurrences > 1
  ) then
    raise exception 'Duplicate answer entries are not allowed';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_answers) item
    left join public.test_template_questions tq
      on tq.test_template_id=v_template.id
     and tq.question_id=(item->>'question_id')::uuid
    left join public.question_options qo
      on qo.question_id=(item->>'question_id')::uuid
     and qo.id=(item->>'option_id')::uuid
    where tq.question_id is null or qo.id is null
  ) then
    raise exception 'One or more answers do not belong to this test';
  end if;

  if exists (
    select 1
    from public.test_template_questions tq
    join public.questions q on q.id=tq.question_id
    where tq.test_template_id=v_template.id
      and q.status='approved'
      and (select count(*) from private.question_answer_keys ak
           where ak.question_id=q.id and ak.is_correct)=0
  ) then
    raise exception 'This test is not ready for scoring. Please contact support.';
  end if;

  select count(*) into v_correct
  from jsonb_array_elements(p_answers) item
  join private.question_answer_keys ak
    on ak.question_id=(item->>'question_id')::uuid
   and ak.option_id=(item->>'option_id')::uuid
   and ak.is_correct=true;

  v_score := round((v_correct::numeric / v_expected::numeric) * 100, 2);
  v_passed := v_score >= v_template.pass_mark_percent;

  select * into v_entitlement
  from public.learner_entitlements
  where user_id=v_user_id
  for update;

  if not found then
    raise exception 'Learner entitlement record is missing';
  end if;

  if v_entitlement.plan_code='free' then
    if v_entitlement.free_tests_used >= v_entitlement.free_tests_granted then
      raise exception 'Free test allowance has been used';
    end if;
    update public.learner_entitlements
      set free_tests_used=free_tests_used+1, updated_at=now()
      where user_id=v_user_id;
    v_period_start := null;
    v_period_end := null;
  elsif v_entitlement.plan_code in ('premium','premium_plus') then
    if v_entitlement.entitlement_status not in ('active','grace_period')
      or v_entitlement.billing_period_end is null
      or v_entitlement.billing_period_end <= now() then
      raise exception 'Subscription is not active';
    end if;
    if v_entitlement.plan_code='premium' and
      (v_entitlement.paid_tests_quota is null or v_entitlement.paid_tests_used >= v_entitlement.paid_tests_quota) then
      raise exception 'Premium test allowance has been used';
    end if;
    update public.learner_entitlements
      set paid_tests_used=paid_tests_used+1, updated_at=now()
      where user_id=v_user_id;
    v_period_start := v_entitlement.billing_period_start;
    v_period_end := v_entitlement.billing_period_end;
  else
    raise exception 'Invalid entitlement plan';
  end if;

  insert into public.test_answers(session_id,question_id,selected_option_id,is_correct,answered_at)
  select p_session_id,
         (item->>'question_id')::uuid,
         (item->>'option_id')::uuid,
         exists (
           select 1 from private.question_answer_keys ak
           where ak.question_id=(item->>'question_id')::uuid
             and ak.option_id=(item->>'option_id')::uuid
             and ak.is_correct=true
         ),
         now()
  from jsonb_array_elements(p_answers) item;

  insert into public.test_submissions(
    session_id,learner_user_id,total_questions,correct_answers,score_percent,passed
  )
  values(p_session_id,v_user_id,v_expected,v_correct,v_score,v_passed);

  insert into public.test_usage_events(
    learner_user_id,session_id,plan_code,usage_period_start,usage_period_end
  )
  values(v_user_id,p_session_id,v_entitlement.plan_code,v_period_start,v_period_end);

  update public.test_sessions
    set status='submitted',submitted_at=now()
    where id=p_session_id;

  insert into public.platform_audit_events(
    actor_user_id,event_type,entity_type,entity_id,details
  )
  values(v_user_id,'k53_test_submitted','test_session',p_session_id,
    jsonb_build_object('score_percent',v_score,'passed',v_passed,'plan_code',v_entitlement.plan_code));

  return jsonb_build_object(
    'session_id',p_session_id,
    'score_percent',v_score,
    'correct_answers',v_correct,
    'total_questions',v_expected,
    'passed',v_passed,
    'completed_at',now(),
    'already_submitted',false
  );
end;
$$;

revoke all on function public.k53_start_test_session(uuid) from public,anon;
revoke all on function public.k53_submit_test(uuid,jsonb) from public,anon;
grant execute on function public.k53_start_test_session(uuid) to authenticated;
grant execute on function public.k53_submit_test(uuid,jsonb) to authenticated;

commit;