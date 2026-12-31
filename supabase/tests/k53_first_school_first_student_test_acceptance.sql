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
insert into public.content_versions(id,version_code,title,status,published_at,school_id,notes)
values ('85000000-0000-4000-8000-000000000001','PILOT-SYNTH-V1','Pilot Synthetic Content','published',now(),
 '82000000-0000-4000-8000-000000000001','School-scoped practice content; school_id=82000000-0000-4000-8000-000000000001');
insert into public.questions(id,school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('86000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000001',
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

-- Establish the authenticated learner device session first so this denial
-- specifically proves the assignment boundary, not an unrelated device gate.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
select set_config('request.headers','{"x-k53-device-session":"33333333-3333-4333-8333-333333333333"}',true);
set local role authenticated;
select public.k53_register_device_session('33333333-3333-4333-8333-333333333333');
reset role;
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

-- The school-level distribution row is not enough to expose the test to every
-- learner. Only the individual assignment RPC grants this learner visibility.
-- Explicitly assume the learner role for these direct SELECT/RLS assertions;
-- the preceding RPC-denial block runs as the migration/test owner.
set local role authenticated;
select count(*)=0 as test_hidden_before_individual_assignment
from public.test_templates where id='88000000-0000-4000-8000-000000000001' \gset
\if :test_hidden_before_individual_assignment
\echo PASS: school-linked test remains hidden until individual learner assignment
\else
\echo FAIL: school-linked test exposed before learner assignment
\quit 3
\endif

-- Learner library visibility must be assignment-gated, not only session-start-gated.
select count(*)=0 as unassigned_test_hidden
from public.test_templates where id='88000000-0000-4000-8000-000000000001' \gset
\if :unassigned_test_hidden
\echo PASS: unassigned learner cannot list or read the published school test
\else
\echo FAIL: unassigned learner can list/read school test
\quit 3
\endif
reset role;

-- Owner assigns the published test to the accepted student.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
select public.k53_school_assign_test_to_learner(
 '82000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001',
 '81000000-0000-4000-8000-000000000002');

-- The assigned learner can now discover and read this published test in their library.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select count(*)=1 as assigned_test_visible
from public.test_templates where id='88000000-0000-4000-8000-000000000001' \gset
\if :assigned_test_visible
\echo PASS: assigned learner sees the published test in their library
\else
\echo FAIL: assigned learner cannot see their assigned test
\quit 3
\endif
reset role;

-- Lifecycle regression: retained assignment must not authorize start/read after suspension.
update public.schools set status='suspended'
where id='82000000-0000-4000-8000-000000000001';
-- Restore the learner JWT identity after the owner performed assignment;
-- the registered device session belongs to this learner, not the owner.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $suspended_denial$
declare v_denied boolean:=false; v_visible integer;
begin
 begin
   perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then
   if sqlerrm not ilike '%workspace is not active%' then raise; end if;
   v_denied:=true;
 end;
 if not v_denied then raise exception 'FAIL: generic RPC allowed test start for suspended school'; end if;
end;
$suspended_denial$;

-- Check the SELECT policy in a direct psql query while the effective role is
-- authenticated. A DO block runs with its block execution context and can
-- accidentally bypass RLS under the migration runner's privileged role.
select count(*)=0 as suspended_test_hidden
from public.test_templates
where id='88000000-0000-4000-8000-000000000001' \gset
\if :suspended_test_hidden
\echo PASS: suspended school test is hidden from assigned learner
\else
\echo FAIL: assigned learner can read suspended school test
\quit 3
\endif
reset role;
update public.schools set status='active'
where id='82000000-0000-4000-8000-000000000001';

-- Lifecycle regression: inactive learner membership also blocks generic RPC and content read.
update public.school_memberships set status='removed'
where school_id='82000000-0000-4000-8000-000000000001'
  and user_id='81000000-0000-4000-8000-000000000002' and role='learner';
set local role authenticated;
do $inactive_member_denial$
declare v_denied boolean:=false; v_visible integer;
begin
 begin
   perform public.k53_start_test_session('88000000-0000-4000-8000-000000000001');
 exception when others then
   if sqlerrm not ilike '%active learner membership%' then raise; end if;
   v_denied:=true;
 end;
 if not v_denied then raise exception 'FAIL: generic RPC allowed test start after learner membership removal'; end if;
 select count(*) into v_visible from public.test_templates
 where id='88000000-0000-4000-8000-000000000001';
 if v_visible<>0 then raise exception 'FAIL: learner can read assigned school test after membership deactivation'; end if;
end;
$inactive_member_denial$;
reset role;
update public.school_memberships set status='active'
where school_id='82000000-0000-4000-8000-000000000001'
  and user_id='81000000-0000-4000-8000-000000000002' and role='learner';

-- Student logs in, opens the assigned school test, submits and receives a server score.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
set local role authenticated;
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
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select count(*)=1 as owner_can_view_result
from public.test_submissions
where learner_user_id='81000000-0000-4000-8000-000000000002' \gset
\if :owner_can_view_result
\echo PASS: school owner can view the first student result
\else
\echo FAIL: school owner cannot view the first student result
\quit 3
\endif
reset role;



-- Second tenant fixture: prove school A's learner and owner cannot discover,
-- read or start school B's assigned test. This is tenant-isolation acceptance,
-- not merely a one-school happy path.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values
 ('81000000-0000-4000-8000-000000000003','second-owner@example.invalid',now(),'{"full_name":"Second School Owner"}'::jsonb),
 ('81000000-0000-4000-8000-000000000004','second-student@example.invalid',now(),'{"full_name":"Second School Learner"}'::jsonb);

insert into public.schools(id,name,slug,status,owner_user_id,branding)
values ('82000000-0000-4000-8000-000000000002','Second Pilot School','second-pilot-school','active',
 '81000000-0000-4000-8000-000000000003','{}'::jsonb);

insert into public.school_invitations(id,school_id,email,role,token_hash,status,expires_at,created_by)
values ('83000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002',
 'second-student@example.invalid','learner',repeat('2',64),'pending',now()+interval '7 days',
 '81000000-0000-4000-8000-000000000003');

set local role service_role;
select public.k53_accept_school_invitation(repeat('2',64),
 '81000000-0000-4000-8000-000000000004','second-student@example.invalid');
reset role;

insert into public.content_versions(id,version_code,title,status,published_at,school_id,notes)
values ('85000000-0000-4000-8000-000000000002','PILOT-SYNTH-V2','Second School Synthetic Content','published',now(),
 '82000000-0000-4000-8000-000000000002','School-scoped practice content; school_id=82000000-0000-4000-8000-000000000002');
insert into public.questions(id,school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('86000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','85000000-0000-4000-8000-000000000002',
 '84000000-0000-4000-8000-000000000001','PILOT-SYNTH-Q2','Second school synthetic question only.','Synthetic explanation.','approved',
 '81000000-0000-4000-8000-000000000003');
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values
 ('87000000-0000-4000-8000-000000000003','86000000-0000-4000-8000-000000000002','A','Second school correct answer',1),
 ('87000000-0000-4000-8000-000000000004','86000000-0000-4000-8000-000000000002','B','Second school incorrect answer',2);
insert into private.question_answer_keys(question_id,option_id,is_correct)
values
 ('86000000-0000-4000-8000-000000000002','87000000-0000-4000-8000-000000000003',true),
 ('86000000-0000-4000-8000-000000000002','87000000-0000-4000-8000-000000000004',false);

insert into public.test_templates(id,school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
values ('88000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','85000000-0000-4000-8000-000000000002',
 '84000000-0000-4000-8000-000000000001','PILOT-SECOND-TEST','Second Pilot School Test',
 'Synthetic tenant-isolation fixture, not official K53 content.',5,80,'published',
 '81000000-0000-4000-8000-000000000003');
insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('88000000-0000-4000-8000-000000000002','86000000-0000-4000-8000-000000000002',1);
insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values ('82000000-0000-4000-8000-000000000002','88000000-0000-4000-8000-000000000002',
 '81000000-0000-4000-8000-000000000003');

select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
select public.k53_school_assign_test_to_learner(
 '82000000-0000-4000-8000-000000000002','88000000-0000-4000-8000-000000000002',
 '81000000-0000-4000-8000-000000000004');

-- First school learner cannot see second school membership, test or assignment,
-- nor use the generic session-start RPC as an alternate tenant entry point.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $cross_tenant_learner$
declare v_denied boolean:=false;
begin
 if exists(select 1 from public.school_memberships
   where school_id='82000000-0000-4000-8000-000000000002'
     and user_id='81000000-0000-4000-8000-000000000004') then
   raise exception 'FAIL: school A learner can read school B membership';
 end if;
 if exists(select 1 from public.test_templates
   where id='88000000-0000-4000-8000-000000000002') then
   raise exception 'FAIL: school A learner can read school B test';
 end if;
 if exists(select 1 from public.school_test_learner_assignments
   where school_id='82000000-0000-4000-8000-000000000002'
     and learner_user_id='81000000-0000-4000-8000-000000000004') then
   raise exception 'FAIL: school A learner can read school B assignment';
 end if;
 begin
   perform public.k53_start_test_session('88000000-0000-4000-8000-000000000002');
 exception when others then
   v_denied:=true;
 end;
 if not v_denied then
   raise exception 'FAIL: school A learner started school B test through generic RPC';
 end if;
 if exists(select 1 from public.test_sessions
   where learner_user_id=auth.uid() and test_template_id='88000000-0000-4000-8000-000000000002') then
   raise exception 'FAIL: denied cross-tenant start created a session';
 end if;
end;
$cross_tenant_learner$;
reset role;

-- School A owner cannot see or assign a school B test either.
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $cross_tenant_owner$
begin
 if exists(select 1 from public.test_templates
   where id='88000000-0000-4000-8000-000000000002') then
   raise exception 'FAIL: school A owner can read school B test';
 end if;
end;
$cross_tenant_owner$;
reset role;

rollback;
