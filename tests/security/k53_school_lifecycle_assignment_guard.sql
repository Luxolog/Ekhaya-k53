-- School lifecycle must revoke assigned learner access and generic session starts.
-- Run only against disposable CI PostgreSQL after synthetic school-content seed.
\set ON_ERROR_STOP on
begin;

set local role authenticated;
do $$
declare
  v_learner uuid := '11000000-0000-4000-8000-000000000004';
  v_school uuid := '70000000-0000-4000-8000-000000000001';
  v_test uuid := '60000000-0000-4000-8000-000000000001';
  v_blocked boolean := false;
begin
  perform set_config('request.jwt.claim.sub',v_learner::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_learner,'role','authenticated')::text,true);

  update public.schools set status='suspended' where id=v_school;
  if exists(select 1 from public.test_templates where id=v_test)
     or exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001')
     or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001') then
    raise exception 'LIFECYCLE RLS FAIL: assigned learner can read school content while school suspended';
  end if;
  begin
    perform public.k53_start_test_session(v_test);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'LIFECYCLE RPC FAIL: generic start RPC allowed session for suspended school';
  end if;

  update public.schools set status='active' where id=v_school;
  update public.school_memberships set status='inactive'
    where school_id=v_school and user_id=v_learner and role='learner';
  if exists(select 1 from public.test_templates where id=v_test)
     or exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001')
     or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001') then
    raise exception 'LIFECYCLE RLS FAIL: inactive learner membership retains school content access';
  end if;
  v_blocked := false;
  begin
    perform public.k53_start_test_session(v_test);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'LIFECYCLE RPC FAIL: generic start RPC allowed session after membership deactivation';
  end if;

  raise notice 'PASS: school suspension and learner membership deactivation revoke assigned content and generic session start';
end $$;
rollback;
