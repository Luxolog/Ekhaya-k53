-- RLS tenant-isolation regression for published school-owned K53 content.
-- Run only in the disposable CI database after the synthetic fixture seed.
\set ON_ERROR_STOP on
begin;

-- Turn fixture A into real school-owned published content.
update public.content_versions
 set status='published',published_at=now(),school_id='70000000-0000-4000-8000-000000000001',notes='School-scoped practice content; school_id=70000000-0000-4000-8000-000000000001'
 where id='30000000-0000-4000-8000-000000000001';
update public.questions set school_id='70000000-0000-4000-8000-000000000001',status='approved'
 where id='40000000-0000-4000-8000-000000000001';
update public.test_templates set content_version_id='30000000-0000-4000-8000-000000000001'
 where id='60000000-0000-4000-8000-000000000001';

-- Create a separate School B version/question/options/test (not shared fixture IDs).
insert into public.content_versions(id,version_code,title,status,notes,school_id,created_by,published_at)
values ('30000000-0000-4000-8000-000000000002','SEC-SYNTH-B-V1','School B Private Version','published',
 'School-scoped practice content; school_id=70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',
 '11000000-0000-4000-8000-000000000005',now());
insert into public.questions(id,school_id,content_version_id,category_id,question_code,prompt,status,created_by)
values ('40000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',
 '30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',
 'SEC-SYNTH-B-Q1','School B private question','approved','11000000-0000-4000-8000-000000000005');
insert into public.question_options(id,question_id,option_key,option_text,display_order)
values ('50000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000002','A','School B option A',1),
 ('50000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000002','B','School B option B',2);
insert into private.question_answer_keys(question_id,option_id,is_correct)
values ('40000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000003',true),
 ('40000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000004',false);
update public.test_templates set content_version_id='30000000-0000-4000-8000-000000000002'
 where id='60000000-0000-4000-8000-000000000002';
insert into public.test_template_questions(test_template_id,question_id,display_order)
values ('60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',1),
 ('60000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',1);
insert into public.school_test_templates(school_id,test_template_id,assigned_by)
values ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001'),
 ('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000006')
on conflict(school_id,test_template_id) do nothing;

insert into public.school_test_learner_assignments(school_id,test_template_id,learner_user_id,assigned_by) values
 ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000004','11000000-0000-4000-8000-000000000001'),
 ('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000008','11000000-0000-4000-8000-000000000006');

-- CI harness registers disposable synthetic identities with one test-only lease;
-- the separate device-session contract verifies replacement/stale-token denial.
insert into private.k53_device_sessions(user_id,device_token_hash,created_at,last_seen_at,expires_at)
select id,md5('ci-only-device-token-00000000000000000000000000000000'),now(),now(),now()+interval '1 day'
from auth.users on conflict(user_id) do update set device_token_hash=excluded.device_token_hash,
  created_at=excluded.created_at,last_seen_at=excluded.last_seen_at,expires_at=excluded.expires_at;
select set_config('request.headers','{\"x-k53-device-session\":\"ci-only-device-token-00000000000000000000000000000000\"}',true);

set local role authenticated;
do $$
declare
 v_a uuid := '11000000-0000-4000-8000-000000000004';
 v_b uuid := '11000000-0000-4000-8000-000000000008';
 v_unassigned uuid := '11000000-0000-4000-8000-000000000009';
 v_owner_a uuid := '11000000-0000-4000-8000-000000000001';
begin
 -- Assigned School A learner: own assigned content only.
 perform set_config('request.jwt.claim.sub',v_a::text,true);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_a,'role','authenticated')::text,true);
 if (select count(*) from public.content_versions where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'))<>1
 or not exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001')
 or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000002')
 or (select count(*) from public.question_options where question_id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'))<>2
 or (select count(*) from public.test_templates where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002'))<>1
 then raise exception 'TENANT RLS FAIL A: versions %, own %, cross question %, options %, templates %', (select count(*) from public.content_versions where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002')), exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001'), exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000002'), (select count(*) from public.question_options where question_id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002')), (select count(*) from public.test_templates where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002')); end if;

 -- School B learner: own assigned content only.
 perform set_config('request.jwt.claim.sub',v_b::text,true);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_b,'role','authenticated')::text,true);
 if (select count(*) from public.content_versions where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'))<>1
 or not exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000002')
 or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001')
 or (select count(*) from public.question_options where question_id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'))<>2
 or (select count(*) from public.test_templates where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002'))<>1
 then raise exception 'TENANT RLS FAIL B: versions %, own %, cross question %, options %, templates %', (select count(*) from public.content_versions where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002')), exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000002'), exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001'), (select count(*) from public.question_options where question_id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002')), (select count(*) from public.test_templates where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002')); end if;

 -- Active but unassigned School A learner must not read private published content.
 perform set_config('request.jwt.claim.sub',v_unassigned::text,true);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_unassigned,'role','authenticated')::text,true);
 if exists(select 1 from public.content_versions where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'))
 or exists(select 1 from public.questions where id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'))
 or exists(select 1 from public.question_options where question_id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'))
 or exists(select 1 from public.test_templates where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002'))
 then raise exception 'TENANT RLS FAIL: unassigned learner reads school-private content'; end if;

 -- School A owner can manage/read their own content but not School B.
 perform set_config('request.jwt.claim.sub',v_owner_a::text,true);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_owner_a,'role','authenticated')::text,true);
 if not exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000001')
 or exists(select 1 from public.content_versions where id='30000000-0000-4000-8000-000000000002')
 or not exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000001')
 or exists(select 1 from public.questions where id='40000000-0000-4000-8000-000000000002')
 then raise exception 'TENANT RLS FAIL: school owner cannot access own content or sees another tenant'; end if;
end $$;
rollback;
