-- Synthetic school-content permission fixtures for disposable CI PostgreSQL only.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','security-owner@example.invalid','{"full_name":"Synthetic School Owner"}'),
 ('10000000-0000-4000-8000-000000000002','security-admin@example.invalid','{"full_name":"Synthetic School Admin"}'),
 ('10000000-0000-4000-8000-000000000003','security-instructor@example.invalid','{"full_name":"Synthetic Instructor"}'),
 ('10000000-0000-4000-8000-000000000004','security-learner@example.invalid','{"full_name":"Synthetic Learner"}'),
 ('10000000-0000-4000-8000-000000000005','security-platform-admin@example.invalid','{"full_name":"Synthetic Platform Admin"}')
on conflict(id) do nothing;
insert into public.platform_user_roles(user_id,role) values
 ('10000000-0000-4000-8000-000000000005','content_admin') on conflict do nothing;
insert into public.schools(id,name,slug,status,owner_user_id) values
 ('70000000-0000-4000-8000-000000000001','Synthetic Security School','k53-security-fixture','active','10000000-0000-4000-8000-000000000001')
on conflict(id) do nothing;
insert into public.school_memberships(school_id,user_id,role,status) values
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','school_owner','active'),
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','school_admin','active'),
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','instructor','active'),
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','learner','active')
on conflict(school_id,user_id) do nothing;
insert into public.content_categories(id,code,name,is_active)
values ('20000000-0000-4000-8000-000000000001','SEC-SYNTH','Synthetic Security Category',true)
on conflict(id) do nothing;
insert into public.content_versions(id,version_code,title,status,created_by)
values ('30000000-0000-4000-8000-000000000001','SEC-SYNTH-V1','Synthetic Security Draft','draft','10000000-0000-4000-8000-000000000005')
on conflict(id) do nothing;
insert into public.questions(id,content_version_id,category_id,question_code,prompt,status,created_by)
values ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SEC-SYNTH-Q1','Synthetic permission fixture question','draft','10000000-0000-4000-8000-000000000005')
on conflict(id) do nothing;
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values
 ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','A','Synthetic A',1),
 ('50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','B','Synthetic B',2)
on conflict(id) do nothing;
insert into private.question_answer_keys(question_id,option_id,is_correct) values
 ('40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',true),
 ('40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002',false)
on conflict(question_id,option_id) do nothing;
insert into public.test_templates(id,content_version_id,category_id,code,title,duration_minutes,pass_mark_percent,status,created_by)
values ('60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SEC-SYNTH-T1','Synthetic Security Draft Test',20,80,'draft','10000000-0000-4000-8000-000000000005')
on conflict(id) do nothing;
insert into public.test_sessions(id,learner_user_id,school_id,test_template_id,content_version_id,status,expires_at)
values ('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','issued',now()+interval '1 hour')
on conflict(id) do nothing;
commit;
