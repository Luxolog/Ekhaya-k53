-- First pilot acceptance: one verified school owner invites one student,
-- the student accepts, receives a school-assigned practice test, completes it,
-- and the school-scoped result is persisted. Disposable PostgreSQL only.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values
 ('81000000-0000-4000-8000-000000000001','pilot-owner@example.invalid',now(),'{"full_name":"Pilot School Owner"}'::jsonb),
 ('81000000-0000-4000-8000-000000000002','pilot-student@example.invalid',now(),'{"full_name":"First Pilot Student"}'::jsonb);

insert into public.schools(id,name,slug,status,owner_user_id,branding)
values ('82000000-0000-4000-8000-000000000001','First Pilot School','first-pilot-school','active',
 '81000000-0000-4000-8000-000000000001','{}'::jsonb);

-- School creation must provision the owner role/membership.
do $owner_check$
begin
 if not exists(select 1 from public.school_memberships
   where school_id='82000000-0000-4000-8000-000000000001'
     and user_id='81000000-0000-4000-8000-000000000001'
     and role='school_owner' and status='active') then
   raise exception 'FAIL: pilot owner membership was not provisioned';
 end if;
end;
$owner_check$;

insert into public.school_invitations(id,school_id,email,role,token_hash,status,expires_at,created_by)
values ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001',
 'pilot-student@example.invalid','learner',repeat('1',64),'pending',now()+interval '7 days',
 '81000000-0000-4000-8000-000000000001');

-- The verified student accepts the single-use invitation via the protected RPC.
set local role service_role;
select public.k53_accept_school_invitation(repeat('1',64),
 '81000000-0000-4000-8000-000000000002','pilot-student@example.invalid');
reset role;

insert into public.content_categories(id,code,name)
values ('84000000-0000-4000-8000-000000000001','PILOT-SYNTH','Pilot Synthetic Category');
insert into public.content_versions(id,version_code,title,status,published_at)
values ('85000000-0000-4000-8000-000000000001','PILOT-SYNTH-V1','Pilot Synthetic Content','published',now());
insert into public.questions(id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('86000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000001',
 '84000000-0000-4000-8000-000000000001','PILOT-SYNTH-Q1','Synthetic pilot question only.','Synthetic pilot explanation.','approved',
 '81000000-0000-4000-8000-000000000001');
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values
 ('87000000-0000-4000-8000-000000000001','86000000-0000-4000-8000-000000000001','A','Synthetic correct answer',1),
 ('87000000-0000-4000-8000-000000000002','86000000-0000-4000-8000-000000000001','B','Synthetic incorrect answer',2);
insert into private.question_answer_keys(question_id,option_id,is_correct)
values
 ('86000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000001',true),
 ('86000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000002',false);
insert into public.test_templates(id,school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
values ('88000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000001',
 '84000000-0000-4000-8000-000000000001','PILOT-FIRST-TEST','First Pilot Practice Test',
 'Synthetic acceptance fixture, not official K53 content.',5,80,'published',
 '81000000-0000-4000-8000-000000000001');
insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('88000000-0000-4000-8000-000000000001','86000000-0000-4000-8000-000000000001',1);
insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values ('82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001',
 '81000000-0000-4000-8000-000000000001');

-- Create a second school with separate content and a learner in that tenant.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('81000000-0000-4000-8000-000000000003','other-owner@example.invalid',now(),'{"full_name":"Other School Owner"}'::jsonb),
       ('81000000-0000-4000-8000-000000000004','other-student@example.invalid',now(),'{"full_name":"Other School Student"}'::jsonb);
insert into public.schools(id,name,slug,status,owner_user_id,branding)
values ('82000000-0000-4000-8000-000000000002','Other Pilot School','other-pilot-school','active',
 '81000000-0000-4000-8000-000000000003','{}'::jsonb);
insert into public.school_memberships(school_id,user_id,role,status)
values ('82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000004','learner','active');
-- School creation provisions the owner membership automatically.
insert into public.content_categories(id,code,name)
values ('84000000-0000-4000-8000-000000000002','PILOT-OTHER','Other Synthetic Category');
insert into public.content_versions(id,version_code,title,status,published_at,notes)
values ('85000000-0000-4000-8000-000000000002','PILOT-OTHER-V1','Other School Private Content','published',now(),
 'School-scoped practice content; school_id=82000000-0000-4000-8000-000000000002');
insert into public.questions(id,school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('86000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','85000000-0000-4000-8000-000000000002',
 '84000000-0000-4000-8000-000000000002','PILOT-OTHER-Q1','Other school private question.','Private explanation.','approved',
 '81000000-0000-4000-8000-000000000003');
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values ('87000000-0000-4000-8000-000000000003','86000000-0000-4000-8000-000000000002','A','Other correct answer',1),
       ('87000000-0000-4000-8000-000000000004','86000000-0000-4000-8000-000000000002','B','Other incorrect answer',2);
insert into private.question_answer_keys(question_id,option_id,is_correct)
values ('86000000-0000-4000-8000-000000000002','87000000-0000-4000-8000-000000000003',true),
       ('86000000-0000-4000-8000-000000000002','87000000-0000-4000-8000-000000000004',false);
insert into public.test_templates(id,school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
values ('88000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','85000000-0000-4000-8000-000000000002',
 '84000000-0000-4000-8000-000000000002','PILOT-OTHER-TEST','Other School Private Test','Isolated fixture.',5,80,'published',
 '81000000-0000-4000-8000-000000000003');
insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('88000000-0000-4000-8000-000000000002','86000000-0000-4000-8000-000000000002',1);
insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values ('82000000-0000-4000-8000-000000000002','88000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000003');
-- The assignment RPC authorizes the caller as School B's owner; do not inherit School A's JWT.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
select public.k53_school_assign_test_to_learner('82000000-0000-4000-8000-000000000002',
 '88000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000004');

-- Tenant B's learner must not read or start Tenant A's assigned test/content.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $cross_school_isolation$
declare v_tests integer; v_versions integer; v_questions integer; v_options integer; v_denied boolean:=false;
begin
 select count(*) into v_tests from public.test_templates where id='88000000-0000-4000-8000-000000000001';
 select count(*) into v_versions from public.content_versions where id='85000000-0000-4000-8000-000000000001';
 select count(*) into v_questions from public.questions where id='86000000-0000-4000-8000-000000000001';
 select count(*) into v_options from public.question_options where question_id='86000000-0000-4000-8000-000000000001';
 if v_tests<>0 or v_versions<>0 or v_questions<>0 or v_options<>0 then
   raise exception 'FAIL: Other school learner can read first school test/content/options (%,%,%,%)',v_tests,v_versions,v_questions,v_options;
 end if;
 begin perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%active learner membership%' and sqlerrm not ilike '%has not been assigned to you%' then raise; end if; v_denied:=true; end;
 if not v_denied then raise exception 'FAIL: Other school learner started first school test'; end if;
end;
$cross_school_isolation$;
reset role;

-- Public shared practice tests remain visible to authenticated learners without school assignment.
insert into public.content_versions(id,version_code,title,status,published_at,notes)
values ('85000000-0000-4000-8000-000000000003','PILOT-PUBLIC-V1','Shared Public Practice Content','published',now(),'Public shared test fixture');
insert into public.questions(id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('86000000-0000-4000-8000-000000000003','85000000-0000-4000-8000-000000000003','84000000-0000-4000-8000-000000000001',
 'PILOT-PUBLIC-Q1','Shared public practice question.','Public explanation.','approved','81000000-0000-4000-8000-000000000001');
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values ('87000000-0000-4000-8000-000000000005','86000000-0000-4000-8000-000000000003','A','Public correct answer',1),
       ('87000000-0000-4000-8000-000000000006','86000000-0000-4000-8000-000000000003','B','Public incorrect answer',2);
insert into private.question_answer_keys(question_id,option_id,is_correct)
values ('86000000-0000-4000-8000-000000000003','87000000-0000-4000-8000-000000000005',true),
       ('86000000-0000-4000-8000-000000000003','87000000-0000-4000-8000-000000000006',false);
insert into public.test_templates(id,school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
values ('88000000-0000-4000-8000-000000000003',null,'85000000-0000-4000-8000-000000000003','84000000-0000-4000-8000-000000000001',
 'PILOT-PUBLIC-TEST','Shared Public Practice Test','Public regression fixture.',5,80,'published','81000000-0000-4000-8000-000000000001');
insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('88000000-0000-4000-8000-000000000003','86000000-0000-4000-8000-000000000003',1);
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $public_test_visibility$
begin
 if not exists(select 1 from public.test_templates where id='88000000-0000-4000-8000-000000000003')
   or not exists(select 1 from public.questions where id='86000000-0000-4000-8000-000000000003')
   or not exists(select 1 from public.question_options where id='87000000-0000-4000-8000-000000000005') then
   raise exception 'FAIL: shared public practice test content hidden from authenticated learner';
 end if;
end;
$public_test_visibility$;
reset role;

-- Before assignment, the student must not start the school test through the
-- legacy generic RPC (the alternate entry point must enforce the same boundary).
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $unassigned_denial$
declare v_denied boolean:=false;
begin
 begin
   perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then
   if sqlerrm not ilike '%has not been assigned to you%' then raise; end if;
   v_denied:=true;
 end;
 if not v_denied then
   raise exception 'FAIL: unassigned learner started school test through generic RPC';
 end if;
 if exists(select 1 from public.test_sessions
   where learner_user_id=auth.uid() and test_template_id='88000000-0000-4000-8000-000000000001') then
   raise exception 'FAIL: denied generic start created a school test session';
 end if;
end;
$unassigned_denial$;

-- Owner assigns the published test to the accepted student.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
select public.k53_school_assign_test_to_learner(
 '82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001',
 '81000000-0000-4000-8000-000000000002');

-- Authenticated school owners must not mutate assignment rows directly;
-- assignment lifecycle is restricted to the validated security-definer RPC.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $direct_assignment_delete_denial$
declare v_denied boolean:=false;
begin
 begin
   delete from public.school_test_learner_assignments
   where school_id='82000000-0000-4000-8000-000000000001'
     and test_template_id='88000000-0000-4000-8000-000000000001'
     and learner_user_id='81000000-0000-4000-8000-000000000002';
 exception when insufficient_privilege then v_denied:=true;
 end;
 if not v_denied then
   raise exception 'FAIL: authenticated owner directly deleted assignment outside RPC';
 end if;
 if not exists(select 1 from public.school_test_learner_assignments
   where school_id='82000000-0000-4000-8000-000000000001'
     and test_template_id='88000000-0000-4000-8000-000000000001'
     and learner_user_id='81000000-0000-4000-8000-000000000002') then
   raise exception 'FAIL: denied direct delete nevertheless removed assignment';
 end if;
end;
$direct_assignment_delete_denial$;
reset role;

-- Revoking the learner's assignment must immediately block both start paths.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
delete from public.school_test_learner_assignments
where school_id='82000000-0000-4000-8000-000000000001'
  and test_template_id='88000000-0000-4000-8000-000000000001'
  and learner_user_id='81000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $revoked_assignment_denial$
declare v_denied integer:=0;
begin
 begin perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%has not been assigned to you%' then raise; end if; v_denied:=v_denied+1; end;
 begin perform public.k53_start_school_test_session('82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%has not been assigned to you%' then raise; end if; v_denied:=v_denied+1; end;
 if v_denied<>2 then raise exception 'FAIL: revoked assignment did not block both start RPCs'; end if;
 if exists(select 1 from public.test_sessions where learner_user_id=auth.uid() and test_template_id='88000000-0000-4000-8000-000000000001') then raise exception 'FAIL: revoked assignment created a test session'; end if;
end;
$revoked_assignment_denial$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
select public.k53_school_assign_test_to_learner(
 '82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001',
 '81000000-0000-4000-8000-000000000002');

-- Retained assignments must not bypass a suspended school or inactive learner membership.
-- Exercise both public start RPCs and assert denial leaves no session behind.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
update public.schools set status='suspended' where id='82000000-0000-4000-8000-000000000001';
set local role authenticated;
do $suspended_assignment_read$
declare v_visible integer;
begin
 select count(*) into v_visible from public.school_test_learner_assignments
 where school_id='82000000-0000-4000-8000-000000000001'
   and test_template_id='88000000-0000-4000-8000-000000000001';
 if v_visible<>0 then raise exception 'FAIL: learner can read assignment while school is suspended'; end if;
end;
$suspended_assignment_read$;
reset role;
do $suspended_school_denial$
declare v_denied integer:=0;
begin
 begin perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%workspace is not active%' then raise; end if; v_denied:=v_denied+1; end;
 begin perform public.k53_start_school_test_session('82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%workspace is not active%' then raise; end if; v_denied:=v_denied+1; end;
 if v_denied<>2 then raise exception 'FAIL: suspended school did not block both start RPCs'; end if;
 if exists(select 1 from public.test_sessions where learner_user_id=auth.uid() and test_template_id='88000000-0000-4000-8000-000000000001') then raise exception 'FAIL: suspended school created a test session'; end if;
end;
$suspended_school_denial$;
update public.schools set status='active' where id='82000000-0000-4000-8000-000000000001';
update public.school_memberships set status='inactive' where school_id='82000000-0000-4000-8000-000000000001' and user_id='81000000-0000-4000-8000-000000000002' and role='learner';
set local role authenticated;
do $inactive_assignment_read$
declare v_visible integer;
begin
 select count(*) into v_visible from public.school_test_learner_assignments
 where school_id='82000000-0000-4000-8000-000000000001'
   and test_template_id='88000000-0000-4000-8000-000000000001';
 if v_visible<>0 then raise exception 'FAIL: inactive learner can read retained assignment'; end if;
end;
$inactive_assignment_read$;
reset role;
do $inactive_membership_denial$
declare v_denied integer:=0;
begin
 begin perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%active learner membership%' then raise; end if; v_denied:=v_denied+1; end;
 begin perform public.k53_start_school_test_session('82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001');
 exception when others then if sqlerrm not ilike '%active learner membership%' then raise; end if; v_denied:=v_denied+1; end;
 if v_denied<>2 then raise exception 'FAIL: inactive membership did not block both start RPCs'; end if;
 if exists(select 1 from public.test_sessions where learner_user_id=auth.uid() and test_template_id='88000000-0000-4000-8000-000000000001') then raise exception 'FAIL: inactive membership created a test session'; end if;
end;
$inactive_membership_denial$;
update public.school_memberships set status='active' where school_id='82000000-0000-4000-8000-000000000001' and user_id='81000000-0000-4000-8000-000000000002' and role='learner';

-- Student logs in, opens the assigned school test, submits and receives a server score.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $journey$
declare
 v_session uuid;
 v_result jsonb;
 v_memberships integer;
 v_submissions integer;
 v_school_id uuid;
begin
 select count(*) into v_memberships from public.school_memberships
 where school_id='82000000-0000-4000-8000-000000000001'
   and user_id=auth.uid() and role='learner' and status='active';
 if v_memberships<>1 then raise exception 'FAIL: student login lacks exactly one active school learner membership'; end if;

 v_session:=public.k53_start_or_resume_school_test_session(
  '82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001');
 select school_id into v_school_id from public.test_sessions where id=v_session;
 if v_school_id<>'82000000-0000-4000-8000-000000000001' then
   raise exception 'FAIL: test session is not scoped to the pilot school';
 end if;

 perform public.k53_save_test_answer_draft(v_session,
  '86000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000001');
 v_result:=public.k53_submit_test(v_session,
  '[{"question_id":"86000000-0000-4000-8000-000000000001","option_id":"87000000-0000-4000-8000-000000000001"}]'::jsonb);
 if coalesce((v_result->>'score_percent')::numeric,0)<>100
   or coalesce((v_result->>'correct_answers')::integer,0)<>1
   or coalesce((v_result->>'passed')::boolean,false) is not true then
   raise exception 'FAIL: first pilot result was not server-scored correctly: %',v_result;
 end if;

 select count(*) into v_submissions from public.test_submissions
 where session_id=v_session and learner_user_id=auth.uid();
 if v_submissions<>1 then raise exception 'FAIL: pilot student result was not persisted exactly once'; end if;
end;
$journey$;

-- School owner can see the learner's recorded result through school scope.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $owner_result$
declare v_results integer;
begin
 select count(*) into v_results from public.test_submissions
 where learner_user_id='81000000-0000-4000-8000-000000000002';
 if v_results<>1 then raise exception 'FAIL: school owner cannot view the first student result'; end if;
end;
$owner_result$;
reset role;

rollback;
