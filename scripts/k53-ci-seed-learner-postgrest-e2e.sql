-- Seed one synthetic learner journey for browser -> PostgREST -> PostgreSQL acceptance.
-- This file runs only against the disposable CI database after repository migrations.
begin;

insert into auth.users(id,email,raw_user_meta_data)
values
 ('14000000-0000-4000-8000-000000000001','postgrest-learner@example.invalid','{"full_name":"Synthetic PostgREST Learner"}'::jsonb),
 ('14000000-0000-4000-8000-000000000002','postgrest-owner@example.invalid','{"full_name":"Synthetic PostgREST School Owner"}'::jsonb);

insert into public.content_categories(id,code,name)
values ('24000000-0000-4000-8000-000000000001','PGRST-SYNTH','Synthetic PostgREST Category');

insert into public.content_versions(id,version_code,title,status,published_at,created_by)
values ('34000000-0000-4000-8000-000000000001','PGRST-SYNTH-V1','Synthetic PostgREST Version','published',now(),
 '14000000-0000-4000-8000-000000000002');

insert into public.questions(id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
values ('44000000-0000-4000-8000-000000000001',
 '34000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001',
 'PGRST-Q001','Which option is the synthetic correct answer?',
 'This explanation is shown only after the assessment is submitted.','approved',
 '14000000-0000-4000-8000-000000000002');

insert into public.question_options(id,question_id,option_key,option_text,display_order)
values
 ('54000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001','A','Correct synthetic answer',1),
 ('54000000-0000-4000-8000-000000000002','44000000-0000-4000-8000-000000000001','B','Incorrect synthetic answer',2);

insert into private.question_answer_keys(question_id,option_id,is_correct)
values
 ('44000000-0000-4000-8000-000000000001','54000000-0000-4000-8000-000000000001',true),
 ('44000000-0000-4000-8000-000000000001','54000000-0000-4000-8000-000000000002',false);

insert into public.test_templates(id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
values ('64000000-0000-4000-8000-000000000001',
 '34000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001',
 'PGRST-SYNTH-TEST','Synthetic PostgREST Practice Test',
 'Disposable browser-to-database acceptance fixture.',20,80,'published',
 '14000000-0000-4000-8000-000000000002');

insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('64000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001',1);

insert into public.schools(id,name,slug,status,owner_user_id,branding)
values ('74000000-0000-4000-8000-000000000001','Coki Driving School','coki-postgrest-e2e','active',
 '14000000-0000-4000-8000-000000000002',
 '{"primary_color":"#0b1726","secondary_color":"#16a477","accent_color":"#e4f6ef"}'::jsonb);

insert into public.school_memberships(school_id,user_id,role,status)
values ('74000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','learner','active');

-- The REST/browser fixture uses this synthetic lease in the x-k53-device-session
-- request header. Seed only the disposable CI database with its matching hash.
insert into private.k53_device_sessions(user_id,device_token_hash,created_at,last_seen_at,expires_at)
values ('14000000-0000-4000-8000-000000000001',
 md5('ci-only-device-token-00000000000000000000000000000000'),
 now(),now(),now()+interval '1 hour');

insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values ('74000000-0000-4000-8000-000000000001','64000000-0000-4000-8000-000000000001',
 '14000000-0000-4000-8000-000000000002');

-- Assign the central published test to this learner, not merely school-wide.
insert into public.school_test_learner_assignments(school_id,test_template_id,learner_user_id,assigned_by)
values ('74000000-0000-4000-8000-000000000001','64000000-0000-4000-8000-000000000001',
 '14000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000002');

update public.learner_entitlements
set plan_code='free',free_tests_granted=3,free_tests_used=0,entitlement_status='active'
where user_id='14000000-0000-4000-8000-000000000001';

commit;
