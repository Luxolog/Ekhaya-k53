-- Verify the actual browser journey wrote exactly one server-side result and debit.
do $block$
declare
  v_session_id uuid;
  v_score numeric;
  v_status text;
  v_submissions integer;
  v_sessions integer;
  v_answers integer;
  v_usage integer;
  v_drafts integer;
  v_used integer;
begin
  select count(*) into v_sessions
  from public.test_sessions
  where learner_user_id='14000000-0000-4000-8000-000000000001'
    and school_id='74000000-0000-4000-8000-000000000001'
    and test_template_id='64000000-0000-4000-8000-000000000001';

  select id,status into v_session_id,v_status
  from public.test_sessions
  where learner_user_id='14000000-0000-4000-8000-000000000001'
    and school_id='74000000-0000-4000-8000-000000000001'
    and test_template_id='64000000-0000-4000-8000-000000000001';

  if v_sessions<>1 then
    raise exception 'FAIL: expected exactly one session after concurrent start/resume, got %',v_sessions;
  end if;

  if v_session_id is null or v_status<>'submitted' then
    raise exception 'FAIL: browser journey did not complete the expected school session';
  end if;

  select count(*),max(score_percent) into v_submissions,v_score
  from public.test_submissions where session_id=v_session_id;
  select count(*) into v_answers from public.test_answers where session_id=v_session_id;
  select count(*) into v_usage from public.test_usage_events where session_id=v_session_id;
  select count(*) into v_drafts from public.test_session_answer_drafts where session_id=v_session_id;
  select free_tests_used into v_used from public.learner_entitlements
  where user_id='14000000-0000-4000-8000-000000000001';

  if v_submissions<>1 or v_answers<>1 or v_usage<>1 or v_drafts<>1 or v_used<>1 then
    raise exception 'FAIL: expected one submission, answer, usage event, saved draft and one allowance debit; got %, %, %, %, %',
      v_submissions,v_answers,v_usage,v_drafts,v_used;
  end if;
  if v_score<>0 then
    raise exception 'FAIL: expected server-calculated 0 score for intentionally incorrect synthetic answer, got %',v_score;
  end if;

  raise notice 'PASS: browser-to-PostgREST-to-PostgreSQL journey produced one server-scored result and one allowance debit.';
end;
$block$;
