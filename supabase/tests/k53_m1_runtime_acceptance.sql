-- Synthetic M1 database runtime acceptance checks.
-- Runs only in the disposable PostgreSQL CI service after repository migrations.
begin;

insert into auth.users(id,email,raw_user_meta_data)
values
 ('10000000-0000-4000-8000-000000000001','m1-learner@example.invalid','{"full_name":"Synthetic M1 Learner"}'::jsonb),
 ('10000000-0000-4000-8000-000000000002','m1-owner@example.invalid','{"full_name":"Synthetic School Owner"}'::jsonb),
 ('10000000-0000-4000-8000-000000000003','m1-school-b-learner@example.invalid','{"full_name":"Synthetic School B Learner"}'::jsonb),
 ('10000000-0000-4000-8000-000000000004','m1-instructor@example.invalid','{"full_name":"Synthetic Instructor"}'::jsonb);

insert into public.content_categories(id,code,name)
values ('20000000-0000-4000-8000-000000000001','M1-SYNTH','Synthetic M1 Category');

insert into public.content_versions(id,version_code,title,status,published_at)
values ('30000000-0000-4000-8000-000000000001','M1-SYNTH-V1','Synthetic M1 Version','published',now());

insert into public.questions(id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('40000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
 'M1-Q001','Synthetic question: choose the correct option.','Synthetic explanation.','approved',
 '10000000-0000-4000-8000-000000000001');

insert into public.question_options(id,question_id,option_key,option_text,display_order)
values
 ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','A','Correct synthetic answer',1),
 ('50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','B','Incorrect synthetic answer',2);

insert into private.question_answer_keys(question_id,option_id,is_correct)
values
 ('40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',true),
 ('40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002',false);

insert into public.test_templates(id,content_version_id,category_id,code,title,duration_minutes,pass_mark_percent,status,created_by)
values ('60000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
 'M1-SYNTH-TEST','Synthetic M1 Test',20,80,'published',
 '10000000-0000-4000-8000-000000000001');

insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',1);

-- The auth.users trigger creates a default entitlement row; update that
-- synthetic fixture rather than inserting a duplicate primary key.
update public.learner_entitlements
set plan_code='free',free_tests_granted=3,free_tests_used=0
where user_id='10000000-0000-4000-8000-000000000001';

-- Start-or-resume must return the same active session on repeated calls.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
create temporary table m1_session(id uuid primary key);
insert into m1_session values(public.k53_start_or_resume_test_session('60000000-0000-4000-8000-000000000001'));
do $block$
declare v_first uuid; v_second uuid;
begin
 select id into v_first from m1_session;
 v_second:=public.k53_start_or_resume_test_session('60000000-0000-4000-8000-000000000001');
 if v_first<>v_second then raise exception 'FAIL: start-or-resume created duplicate active sessions'; end if;
end;
$block$;

-- Save and retrieve a private draft. The result must contain no answer-key field.
select public.k53_save_test_answer_draft(
 (select id from m1_session),'40000000-0000-4000-8000-000000000001',
 '50000000-0000-4000-8000-000000000001'
);
do $block$
declare v_drafts jsonb;
begin
 v_drafts:=public.k53_get_test_answer_drafts((select id from m1_session));
 if jsonb_array_length(v_drafts)<>1 then raise exception 'FAIL: saved draft not restored'; end if;
 if v_drafts::text ilike '%is_correct%' or v_drafts::text ilike '%answer_key%' then
   raise exception 'FAIL: answer-key metadata leaked in learner draft response';
 end if;
end;
$block$;

-- A mismatched client payload must be rejected and must not debit allowance.
do $block$
declare v_session uuid; v_failed boolean:=false; v_used integer;
begin
 v_session:=public.k53_start_or_resume_test_session('60000000-0000-4000-8000-000000000001');
 perform public.k53_save_test_answer_draft(v_session,'40000000-0000-4000-8000-000000000001',
   '50000000-0000-4000-8000-000000000001');
 begin
   perform public.k53_submit_test(v_session,
     '[{"question_id":"40000000-0000-4000-8000-000000000001","option_id":"50000000-0000-4000-8000-000000000002"}]'::jsonb);
 exception when others then
   if sqlerrm not ilike '%match the saved answer drafts exactly%' then raise; end if;
   v_failed:=true;
 end;
 if not v_failed then raise exception 'FAIL: mismatched submission payload was accepted'; end if;
 select free_tests_used into v_used from public.learner_entitlements
 where user_id='10000000-0000-4000-8000-000000000001';
 if v_used<>0 then raise exception 'FAIL: rejected submission consumed a free test credit'; end if;
 if (select status from public.test_sessions where id=v_session)<>'in_progress' then
   raise exception 'FAIL: rejected submission changed session status';
 end if;
end;
$block$;

-- Correct submission scores on the server and a repeat submit is idempotent.
do $block$
declare v_session uuid; v_first jsonb; v_second jsonb; v_used integer; v_events integer;
begin
 v_session:=public.k53_start_or_resume_test_session('60000000-0000-4000-8000-000000000001');
 v_first:=public.k53_submit_test(v_session,
   '[{"question_id":"40000000-0000-4000-8000-000000000001","option_id":"50000000-0000-4000-8000-000000000001"}]'::jsonb);
 if coalesce((v_first->>'score_percent')::numeric,0)<>100
   or coalesce((v_first->>'correct_answers')::integer,0)<>1
   or coalesce((v_first->>'passed')::boolean,false) is not true then
   raise exception 'FAIL: server-side scoring result incorrect: %',v_first;
 end if;
 v_second:=public.k53_submit_test(v_session,
   '[{"question_id":"40000000-0000-4000-8000-000000000001","option_id":"50000000-0000-4000-8000-000000000001"}]'::jsonb);
 if coalesce((v_second->>'already_submitted')::boolean,false) is not true then
   raise exception 'FAIL: repeat submission did not return existing result';
 end if;
 select free_tests_used into v_used from public.learner_entitlements
 where user_id='10000000-0000-4000-8000-000000000001';
 select count(*) into v_events from public.test_usage_events
 where learner_user_id='10000000-0000-4000-8000-000000000001';
 if v_used<>1 or v_events<>1 then
   raise exception 'FAIL: duplicate submission debited allowance more than once';
 end if;
end;
$block$;

-- Expired attempts must be marked expired without a result or credit debit.
do $block$
declare v_expired_session uuid; v_result jsonb; v_used integer;
begin
 insert into public.test_sessions(learner_user_id,test_template_id,content_version_id,status,started_at,expires_at)
 values ('10000000-0000-4000-8000-000000000001',
 '60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
 'in_progress',now()-interval '1 hour',now()-interval '1 minute')
 returning id into v_expired_session;
 v_result:=public.k53_submit_test(v_expired_session,
   '[{"question_id":"40000000-0000-4000-8000-000000000001","option_id":"50000000-0000-4000-8000-000000000001"}]'::jsonb);
 if coalesce((v_result->>'expired')::boolean,false) is not true then
   raise exception 'FAIL: expired session did not return structured expiry';
 end if;
 if (select status from public.test_sessions where id=v_expired_session)<>'expired' then
   raise exception 'FAIL: expired status did not persist';
 end if;
 if exists(select 1 from public.test_submissions where session_id=v_expired_session) then
   raise exception 'FAIL: expired session produced a result';
 end if;
 select free_tests_used into v_used from public.learner_entitlements
 where user_id='10000000-0000-4000-8000-000000000001';
 if v_used<>1 then raise exception 'FAIL: expired attempt consumed a credit'; end if;
end;
$block$;

-- School-specific starts must remain isolated from personal and other-school sessions.
insert into public.schools(id,name,slug,status,owner_user_id)
values
 ('70000000-0000-4000-8000-000000000001','Synthetic School A','m1-synthetic-a','active','10000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000002','Synthetic School B','m1-synthetic-b','active','10000000-0000-4000-8000-000000000002');
insert into public.school_memberships(school_id,user_id,role,status)
values
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','learner','active'),
 ('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','learner','active'),
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','instructor','active');
-- The school creation/owner trigger provisions the owner membership. Assert it
-- exists instead of inserting a duplicate fixture row.
do $owner_fixture$
begin
 if not exists(select 1 from public.school_memberships
   where school_id='70000000-0000-4000-8000-000000000001'
     and user_id='10000000-0000-4000-8000-000000000002'
     and role='school_owner' and status='active') then
   raise exception 'FAIL: school owner membership was not provisioned by school creation';
 end if;
end;
$owner_fixture$;

-- Membership role boundary regression: owner cannot self-edit, assign owner role, or
-- activate a school via direct table writes. Manager may grant school_admin to
-- another member (current product policy), but cannot grant school_owner.

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
set role authenticated;
do $role_boundary$
declare v_rows integer; v_failed boolean:=false;
begin
 update public.school_memberships set role='school_admin'
 where school_id='70000000-0000-4000-8000-000000000001' and user_id=auth.uid();
 get diagnostics v_rows=row_count;
 if v_rows<>0 then raise exception 'FAIL: school owner self-promoted via membership update'; end if;

 begin
   update public.school_memberships set role='school_owner'
   where school_id='70000000-0000-4000-8000-000000000001'
     and user_id='10000000-0000-4000-8000-000000000001';
 exception when insufficient_privilege or check_violation then
   v_failed:=true;
 end;
 if not v_failed then
   if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001'
      and user_id='10000000-0000-4000-8000-000000000001' and role='school_owner') then
     raise exception 'FAIL: manager assigned school_owner role';
   end if;
 end if;

 -- Assert the documented current behavior without expanding privileges:
 -- manager can promote another member to school_admin, not to owner.
 update public.school_memberships set role='school_admin'
 where school_id='70000000-0000-4000-8000-000000000001'
   and user_id='10000000-0000-4000-8000-000000000001';
 if not exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001'
    and user_id='10000000-0000-4000-8000-000000000001' and role='school_admin') then
   raise exception 'FAIL: manager school_admin promotion behavior differs from current policy';
 end if;
update public.school_memberships set role='learner'
 where school_id='70000000-0000-4000-8000-000000000001'
   and user_id='10000000-0000-4000-8000-000000000001';
end;
$role_boundary$;
reset role;

insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values
 ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');
insert into public.school_instructor_learners(school_id,instructor_user_id,learner_user_id,assigned_by)
values ('70000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000004',
 '10000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $block$
declare v_a uuid; v_a_again uuid; v_b uuid; v_personal uuid; v_denied boolean:=false;
begin
 v_personal:=public.k53_start_or_resume_test_session('60000000-0000-4000-8000-000000000001');
 v_a:=public.k53_start_or_resume_school_test_session('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001');
 v_a_again:=public.k53_start_or_resume_school_test_session('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001');
 begin
   perform public.k53_start_or_resume_school_test_session('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001');
 exception when others then
   if sqlerrm not ilike '%active learner membership%' then raise; end if;
   v_denied:=true;
 end;
 if not v_denied then raise exception 'FAIL: learner A accessed school B assessment'; end if;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 v_b:=public.k53_start_or_resume_school_test_session('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001');
 if v_a<>v_a_again then raise exception 'FAIL: school start-or-resume created duplicate session'; end if;
 if v_a=v_b or v_a=v_personal or v_b=v_personal then
   raise exception 'FAIL: personal and school session scopes were mixed';
 end if;
 if (select school_id from public.test_sessions where id=v_a)<>'70000000-0000-4000-8000-000000000001'
   or (select school_id from public.test_sessions where id=v_b)<>'70000000-0000-4000-8000-000000000002' then
   raise exception 'FAIL: school session assigned to wrong tenant';
 end if;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
end;
$block$;

-- Authenticated callers can use the narrow RPC but cannot read the draft table directly.
select public.k53_save_test_answer_draft(
 (select id from public.test_sessions where school_id='70000000-0000-4000-8000-000000000001'
  and status='in_progress' order by created_at desc limit 1),
 '40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001'
);
-- Complete a school-scoped learner attempt so instructor reporting can be tested against real synthetic rows.
select public.k53_submit_test(
 (select id from public.test_sessions where school_id='70000000-0000-4000-8000-000000000001'
  and status='in_progress' order by created_at desc limit 1),
 '[{"question_id":"40000000-0000-4000-8000-000000000001","option_id":"50000000-0000-4000-8000-000000000001"}]'::jsonb
);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
set role authenticated;
do $block$
declare
 v_failed boolean:=false;
 v_key_denied boolean:=false;
 v_admin_rpc_denied boolean:=false;
 v_session uuid;
 v_other_school_sessions integer;
 v_visible integer;
begin
 -- Learner A sees only their own school sessions.
 select id into v_session from public.test_sessions
 where school_id='70000000-0000-4000-8000-000000000001' and learner_user_id=auth.uid()
 order by created_at desc limit 1;
 if v_session is null then raise exception 'FAIL: learner cannot read own school session'; end if;
 select count(*) into v_other_school_sessions from public.test_sessions
 where school_id='70000000-0000-4000-8000-000000000002';
 if v_other_school_sessions<>0 then raise exception 'FAIL: learner A can read school B sessions through RLS'; end if;

 -- Learners cannot directly read answer keys or durable answer drafts.
 begin
   execute 'select count(*) from private.question_answer_keys';
 exception when insufficient_privilege then
   v_key_denied:=true;
 end;
 if not v_key_denied then raise exception 'FAIL: authenticated learner has direct answer-key access'; end if;
 begin
   execute 'select count(*) from public.test_session_answer_drafts';
 exception when insufficient_privilege then
   v_failed:=true;
 end;
 if not v_failed then raise exception 'FAIL: authenticated learner has direct draft-table access'; end if;
 begin
   perform public.k53_admin_get_question_answer_key('40000000-0000-4000-8000-000000000001');
 exception when insufficient_privilege then
   v_admin_rpc_denied:=true;
 end;
 if not v_admin_rpc_denied then raise exception 'FAIL: non-admin learner can invoke answer-key administration RPC'; end if;

 -- Learner B cannot read School A records.
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 select count(*) into v_other_school_sessions from public.test_sessions
 where school_id='70000000-0000-4000-8000-000000000001';
 if v_other_school_sessions<>0 then raise exception 'FAIL: learner B can read school A sessions through RLS'; end if;

 -- An instructor can read only their explicitly assigned learner and that learner's school results.
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
 select count(*) into v_visible from public.school_instructor_learners
 where school_id='70000000-0000-4000-8000-000000000001'
   and instructor_user_id=auth.uid()
   and learner_user_id='10000000-0000-4000-8000-000000000001';
 if v_visible<>1 then raise exception 'FAIL: instructor cannot read own learner assignment'; end if;
 select count(*) into v_visible from public.test_sessions
 where school_id='70000000-0000-4000-8000-000000000001'
   and learner_user_id='10000000-0000-4000-8000-000000000001';
 if v_visible<>1 then raise exception 'FAIL: instructor cannot read assigned learner session'; end if;
 select count(*) into v_visible from public.test_sessions
 where school_id='70000000-0000-4000-8000-000000000002';
 if v_visible<>0 then raise exception 'FAIL: instructor can read unassigned school sessions'; end if;
 select count(*) into v_visible from public.test_submissions
 where learner_user_id='10000000-0000-4000-8000-000000000001';
 if v_visible<>1 then raise exception 'FAIL: instructor cannot read assigned learner result'; end if;
 select count(*) into v_visible from public.test_submissions
 where learner_user_id='10000000-0000-4000-8000-000000000003';
 if v_visible<>0 then raise exception 'FAIL: instructor can read unassigned learner result'; end if;
 select count(*) into v_visible from public.profiles
 where id='10000000-0000-4000-8000-000000000001';
 if v_visible<>1 then raise exception 'FAIL: instructor cannot read assigned learner profile'; end if;
 select count(*) into v_visible from public.profiles
 where id='10000000-0000-4000-8000-000000000003';
 if v_visible<>0 then raise exception 'FAIL: instructor can read unassigned learner profile'; end if;
end;
$block$;
reset role;

-- Another learner cannot save or retrieve the first learner's personal session drafts.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $block$
declare v_session uuid; v_failed boolean:=false;
begin
 select id into v_session from m1_session;
 begin
   perform public.k53_get_test_answer_drafts(v_session);
 exception when others then
   if sqlerrm not ilike '%Test session not found%' then raise; end if;
   v_failed:=true;
 end;
 if not v_failed then raise exception 'FAIL: cross-learner draft access was allowed'; end if;
end;
$block$;

rollback;
