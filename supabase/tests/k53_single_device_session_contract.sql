-- One-current-device-session contract, disposable PostgreSQL only.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('16000000-0000-4000-8000-000000000001','device-session@example.invalid',now(),'{}'::jsonb);
select set_config('request.jwt.claim.sub','16000000-0000-4000-8000-000000000001',true);
select set_config('request.headers','{"x-k53-device-session":"11111111-1111-4111-8111-111111111111"}',true);
set local role authenticated;
select public.k53_register_device_session('11111111-1111-4111-8111-111111111111');
do $$
begin
 if not private.k53_current_device_session_valid() then
   raise exception 'FAIL: newly registered device token was not accepted';
 end if;
end $$;

-- Registering a second device replaces the first token for this user.
select set_config('request.headers','{"x-k53-device-session":"22222222-2222-4222-8222-222222222222"}',true);
select public.k53_register_device_session('22222222-2222-4222-8222-222222222222');
select set_config('request.headers','{"x-k53-device-session":"11111111-1111-4111-8111-111111111111"}',true);
do $$
begin
 if private.k53_current_device_session_valid() then
   raise exception 'FAIL: previous device token remained valid after replacement';
 end if;
end $$;
select set_config('request.headers','{"x-k53-device-session":"22222222-2222-4222-8222-222222222222"}',true);
do $$
begin
 if not private.k53_current_device_session_valid() then
   raise exception 'FAIL: replacement device token was not accepted';
 end if;
end $$;

-- SECURITY DEFINER test RPCs bypass RLS, so verify they reject a stale lease first.
select set_config('request.headers','{"x-k53-device-session":"11111111-1111-4111-8111-111111111111"}',true);
do $$
begin
  begin
    perform public.k53_start_test_session('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'FAIL: stale device reached privileged test-start RPC';
  exception when sqlstate '28000' then
    if sqlerrm not like '%device session is no longer authorized%' then raise; end if;
  end;
  begin
    perform public.k53_get_test_review('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
    raise exception 'FAIL: stale device reached privileged completed-review RPC';
  exception when sqlstate '28000' then
    if sqlerrm not like '%device session is no longer authorized%' then raise; end if;
  end;
  begin
    perform public.k53_get_immediate_answer_feedback('dddddddd-dddd-4ddd-8ddd-dddddddddddd','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
    raise exception 'FAIL: stale device reached privileged immediate-answer-feedback RPC';
  exception when sqlstate '28000' then
    if sqlerrm not like '%device session is no longer authorized%' then raise; end if;
  end;
  begin
    perform public.k53_submit_test('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','[]'::jsonb);
    raise exception 'FAIL: stale device reached privileged test-submit RPC';
  exception when sqlstate '28000' then
    if sqlerrm not like '%device session is no longer authorized%' then raise; end if;
  end;
end $$;

-- Protected learner and tenant tables must all have restrictive session guards.
do $$
declare t text;
begin
 foreach t in array array[
   'profiles','schools','school_memberships','school_test_learner_assignments',
   'school_test_templates','school_instructor_learners','school_study_settings',
   'test_templates','test_template_questions','questions','question_options',
   'question_media','content_versions','content_categories',
   'learner_entitlements','test_sessions','test_answers','test_submissions',
   'test_usage_events','school_invitations','instructor_learner_assignments'
 ] loop
   if to_regclass('public.'||t) is not null and not exists(
     select 1 from pg_policies where schemaname='public' and tablename=t
       and policyname='k53_device_session_guard' and permissive='RESTRICTIVE'
       and roles @> array['authenticated']::name[]
   ) then
     raise exception 'FAIL: missing restrictive current-device policy on public.%',t;
   end if;
 end loop;
end $$;
reset role;
rollback;
