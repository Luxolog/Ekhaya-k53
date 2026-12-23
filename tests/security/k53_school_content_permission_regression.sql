-- K53 school-role content mutation regression assertions.
-- Run ONLY on a disposable branch-migration test database with synthetic identities.
-- This file deliberately fails closed if fixtures/functions are missing.
\set ON_ERROR_STOP on
begin;
select set_config('request.headers','{"x-k53-device-session":"ci-only-device-token-00000000000000000000000000000000"}',true);
set local role authenticated;

do $$
declare
  v_school_owner uuid := '11000000-0000-4000-8000-000000000001';
  v_school_admin uuid := '11000000-0000-4000-8000-000000000002';
  v_instructor uuid := '11000000-0000-4000-8000-000000000003';
  v_learner uuid := '11000000-0000-4000-8000-000000000004';
  v_platform_admin uuid := '11000000-0000-4000-8000-000000000005';
  v_question uuid;
  v_version uuid;
  v_category uuid;
  v_template uuid;
  v_session uuid;
  v_options jsonb := '[{"option_key":"A","option_text":"Synthetic A","is_correct":true},{"option_key":"B","option_text":"Synthetic B","is_correct":false}]'::jsonb;
  v_role uuid;
begin
  if not exists(select 1 from auth.users where id=v_school_owner)
    or not exists(select 1 from auth.users where id=v_school_admin)
    or not exists(select 1 from auth.users where id=v_instructor)
    or not exists(select 1 from auth.users where id=v_learner)
    or not exists(select 1 from auth.users where id=v_platform_admin) then
    raise exception 'Missing synthetic auth fixture identities; run isolated test seed first';
  end if;

  -- Load draft fixture references while authenticated as the Ekhaya content admin;
  -- school users correctly cannot read draft backend content.
  perform set_config('request.jwt.claim.sub',v_platform_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_platform_admin,'role','authenticated')::text,true);
  select id into v_version from public.content_versions where version_code='SEC-SYNTH-V1';
  select id into v_category from public.content_categories where code='SEC-SYNTH';
  select id into v_question from public.questions where question_code='SEC-SYNTH-Q1';
  select id into v_template from public.test_templates where code='SEC-SYNTH-T1';
  select id into v_session from public.test_sessions where id='80000000-0000-4000-8000-000000000001';
  if v_version is null or v_category is null or v_question is null or v_template is null or v_session is null then
    raise exception 'Missing synthetic security fixture records; run isolated test seed first';
  end if;

  foreach v_role in array array[v_school_owner,v_school_admin,v_instructor] loop
    perform set_config('request.jwt.claim.sub',v_role::text,true);
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_role,'role','authenticated')::text,true);

    begin
      insert into public.questions(content_version_id,category_id,question_code,prompt,status,created_by)
      values(v_version,v_category,'SEC-NEG-'||v_role,'Synthetic denied question','draft',v_role);
      raise exception 'SECURITY FAIL: school role inserted question';
    exception when insufficient_privilege then null; end;

    begin
      update public.questions set prompt='tampered' where id=v_question;
      if found then raise exception 'SECURITY FAIL: school role updated question'; end if;
    exception when insufficient_privilege then null; end;

    begin
      delete from public.test_templates where id=v_template;
      if found then raise exception 'SECURITY FAIL: school role deleted test template'; end if;
    exception when insufficient_privilege then null; end;

    begin
      perform public.k53_admin_publish_test_template(v_template);
      raise exception 'SECURITY FAIL: school role published test template';
    exception when insufficient_privilege then null; end;

    begin
      perform public.k53_admin_update_question(v_question,'SEC-EDIT','Tampered','',v_options);
      raise exception 'SECURITY FAIL: school role called question authoring RPC';
    exception when insufficient_privilege then null; end;
  end loop;

  perform set_config('request.jwt.claim.sub',v_platform_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_platform_admin,'role','authenticated')::text,true);
  if not private.is_platform_admin() then
    raise exception 'Platform admin fixture is not authorized; positive control failed';
  end if;

  -- School owner must not self-promote, change school status, or appoint a school admin.
  perform set_config('request.jwt.claim.sub',v_school_owner::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_school_owner,'role','authenticated')::text,true);

  begin
    update public.school_memberships set role='school_admin'
     where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_owner;
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_owner and role<>'school_owner') then
    raise exception 'SECURITY FAIL: school owner self-promoted';
  end if;

  begin
    update public.schools set status='active' where id='70000000-0000-4000-8000-000000000001';
    raise exception 'SECURITY FAIL: school owner changed platform-controlled status';
  exception when insufficient_privilege then null; end;

  begin
    update public.school_memberships set role='school_admin'
     where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner;
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner and role='school_admin') then
    raise exception 'SECURITY FAIL: school owner granted school_admin role';
  end if;

  -- School admin cannot elevate their own role or appoint a school admin/owner.
  perform set_config('request.jwt.claim.sub',v_school_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_school_admin,'role','authenticated')::text,true);
  begin
  update public.school_memberships set role='school_owner'
   where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_admin;
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_admin and role='school_owner') then
    raise exception 'SECURITY FAIL: school admin self-elevated to owner';
  end if;
  begin
    update public.school_memberships set role='school_admin'
     where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner;
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner and role='school_admin') then
    raise exception 'SECURITY FAIL: school admin appointed another school admin';
  end if;

  -- Platform admin positive control: status RPC and membership role administration succeed.
  perform set_config('request.jwt.claim.sub',v_platform_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_platform_admin,'role','authenticated')::text,true);
  perform public.k53_admin_set_school_status('70000000-0000-4000-8000-000000000001','pending');
  if (select status from public.schools where id='70000000-0000-4000-8000-000000000001') <> 'pending' then
    raise exception 'SECURITY FAIL: platform admin status RPC positive control failed';
  end if;
  update public.school_memberships set role='instructor'
   where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner;
  if not exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_learner and role='instructor') then
    raise exception 'SECURITY FAIL: platform admin membership role positive control failed';
  end if;

  -- Platform admin can inspect both school memberships (positive control).
  perform set_config('request.jwt.claim.sub',v_platform_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_platform_admin,'role','authenticated')::text,true);
  if not exists(select 1 from public.school_memberships where user_id='11000000-0000-4000-8000-000000000004')
     or not exists(select 1 from public.school_memberships where user_id='11000000-0000-4000-8000-000000000008') then
    raise exception 'SECURITY FAIL: platform admin cannot inspect school membership records';
  end if;

  -- Learner can read their own profile/membership and must not enumerate another learner's data.
  perform set_config('request.jwt.claim.sub',v_learner::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_learner,'role','authenticated')::text,true);
  if not exists(select 1 from public.school_memberships where user_id=v_learner)
     or exists(select 1 from public.school_memberships where user_id in ('11000000-0000-4000-8000-000000000008','11000000-0000-4000-8000-000000000009')) then
    raise exception 'SECURITY FAIL: learner membership directory leaks other learners or hides own membership';
  end if;
  if exists(select 1 from public.profiles where id in ('11000000-0000-4000-8000-000000000008','11000000-0000-4000-8000-000000000009')) then
    raise exception 'SECURITY FAIL: learner can read unrelated learner profiles';
  end if;

  -- School admin must not alter another school's membership, even by targeting its row.
  perform set_config('request.jwt.claim.sub',v_school_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_school_admin,'role','authenticated')::text,true);
  begin
    update public.school_memberships set status='inactive'
     where school_id='70000000-0000-4000-8000-000000000002' and user_id='11000000-0000-4000-8000-000000000008';
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000002' and user_id='11000000-0000-4000-8000-000000000008' and status='inactive') then
    raise exception 'SECURITY FAIL: School A admin changed School B membership';
  end if;

  -- A school owner cannot change the membership status of their own account.
  perform set_config('request.jwt.claim.sub',v_school_owner::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_school_owner,'role','authenticated')::text,true);
  begin
    update public.school_memberships set status='inactive'
     where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_owner;
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=v_school_owner and status='inactive') then
    raise exception 'SECURITY FAIL: school owner changed own membership status';
  end if;

  -- Cross-tenant and assignment boundaries against real RLS-filtered rows.
  perform set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000003',true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub','11000000-0000-4000-8000-000000000003','role','authenticated')::text,true);
  raise notice 'test_sessions RLS enabled: %', (select relrowsecurity from pg_class where oid='public.test_sessions'::regclass);
  raise notice 'Instructor school membership visible: %', (select count(*) from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=auth.uid() and role='instructor' and status='active');
  raise notice 'Instructor can_manage_school(School A): %', private.can_manage_school('70000000-0000-4000-8000-000000000001');
  raise notice 'Assignment join matches session fields: %', (select count(*) from public.test_sessions s join public.school_instructor_learners il on il.school_id=s.school_id and il.learner_user_id=s.learner_user_id and il.instructor_user_id=auth.uid() where s.id='80000000-0000-4000-8000-000000000001');
  raise notice 'test_sessions SELECT policies: %', (select coalesce(jsonb_agg(jsonb_build_object('name',policyname,'permissive',permissive,'roles',roles,'qual',qual)), '[]'::jsonb) from pg_policies where schemaname='public' and tablename='test_sessions' and cmd='SELECT');
  raise notice 'Instructor auth.uid(): %', auth.uid();
  raise notice 'Instructor sessions visible: assigned %, unassigned %, School B %', (select count(*) from public.test_sessions where id='80000000-0000-4000-8000-000000000001'), (select count(*) from public.test_sessions where id='80000000-0000-4000-8000-000000000002'), (select count(*) from public.test_sessions where id='80000000-0000-4000-8000-000000000003');
  raise notice 'Instructor assignment rows visible: %', (select count(*) from public.school_instructor_learners where instructor_user_id='11000000-0000-4000-8000-000000000003' and learner_user_id='11000000-0000-4000-8000-000000000004');
  raise notice 'Instructor assignment exists without RLS check (diagnostic via fixture): %', (select count(*) from public.school_instructor_learners where school_id='70000000-0000-4000-8000-000000000001');
  raise notice 'Instructor visible test sessions: %', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'learner',learner_user_id,'school',school_id)), '[]'::jsonb) from public.test_sessions);
  if (select count(*) from public.test_sessions) <> 1
     or exists(select 1 from public.test_sessions where id in ('80000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000003')) then
    raise exception 'SECURITY FAIL: School A instructor sees unassigned learner or School B session';
  end if;
  if not exists(select 1 from public.school_memberships where user_id='11000000-0000-4000-8000-000000000004')
     or exists(select 1 from public.school_memberships where user_id in ('11000000-0000-4000-8000-000000000007','11000000-0000-4000-8000-000000000008','11000000-0000-4000-8000-000000000009')) then
    raise exception 'SECURITY FAIL: School A instructor learner directory exposes an unassigned or cross-school learner';
  end if;

  perform set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub','11000000-0000-4000-8000-000000000001','role','authenticated')::text,true);
  raise notice 'School A owner can_manage_school: %', private.can_manage_school('70000000-0000-4000-8000-000000000001');
  raise notice 'School A owner membership visible: %', (select count(*) from public.school_memberships where school_id='70000000-0000-4000-8000-000000000001' and user_id=auth.uid() and role='school_owner' and status='active');
  raise notice 'School A owner visible sessions: %', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'school',school_id,'learner',learner_user_id)), '[]'::jsonb) from public.test_sessions);
  if (select count(*) from public.test_sessions) <> 2
     or exists(select 1 from public.test_sessions where id='80000000-0000-4000-8000-000000000003') then
    raise exception 'SECURITY FAIL: School A owner sees School B session or cannot see own school sessions';
  end if;

  perform set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000008',true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub','11000000-0000-4000-8000-000000000008','role','authenticated')::text,true);
  if (select count(*) from public.test_sessions) <> 1
     or exists(select 1 from public.test_sessions where id in ('80000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002')) then
    raise exception 'SECURITY FAIL: School B learner can read another learner/school session';
  end if;
end $$;
rollback;
