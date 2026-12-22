-- School lifecycle must revoke assigned learner access and generic session starts.
-- Run only against disposable CI PostgreSQL after synthetic school-content seed.
\set ON_ERROR_STOP on
begin;

-- Fixture lifecycle changes are performed by the disposable DB owner before
-- impersonating the learner; authenticated users must not update school state.
update public.schools set status='suspended'
where id='70000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000004","role":"authenticated"}',true);

do $$
declare
  v_test uuid := '60000000-0000-4000-8000-000000000001';
  v_blocked boolean := false;
begin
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
  raise notice 'PASS: suspended school blocks assigned content and generic session start';
end $$;

reset role;
update public.schools set status='active'
where id='70000000-0000-4000-8000-000000000001';
update public.school_memberships set status='inactive'
where school_id='70000000-0000-4000-8000-000000000001'
  and user_id='11000000-0000-4000-8000-000000000004' and role='learner';

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000004","role":"authenticated"}',true);

do $$
declare
  v_test uuid := '60000000-0000-4000-8000-000000000001';
  v_blocked boolean := false;
begin
  if exists(select 1 from public.test_templates where id=v_test)
     or exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001')
     or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001') then
    raise exception 'LIFECYCLE RLS FAIL: inactive learner membership retains school content access';
  end if;
  begin
    perform public.k53_start_test_session(v_test);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'LIFECYCLE RPC FAIL: generic start RPC allowed session after membership deactivation';
  end if;
  raise notice 'PASS: inactive learner membership blocks assigned content and generic session start';
end $$;
rollback;
