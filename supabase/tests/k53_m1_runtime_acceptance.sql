-- Synthetic M1 database runtime acceptance checks.
-- Runs only in the disposable PostgreSQL CI service after repository migrations.
begin;

insert into auth.users(id,email,raw_user_meta_data)
values
 ('10000000-0000-4000-8000-000000000001','m1-learner@example.invalid','{"full_name":"Synthetic M1 Learner"}'::jsonb),
 ('10000000-0000-4000-8000-000000000002','m1-other@example.invalid','{"full_name":"Synthetic Other Learner"}'::jsonb);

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

insert into public.learner_entitlements(user_id,plan_code,free_tests_granted,free_tests_used)
values ('10000000-0000-4000-8000-000000000001','free',3,0);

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

-- Another learner cannot save or retrieve the first learner's session drafts.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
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
