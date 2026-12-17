-- K53 school-role content mutation regression assertions.
-- Run ONLY on a disposable branch-migration test database with synthetic identities.
-- This file deliberately fails closed if fixtures/functions are missing.
\set ON_ERROR_STOP on
begin;

do $$
declare
  v_school_owner uuid := '10000000-0000-4000-8000-000000000001';
  v_school_admin uuid := '10000000-0000-4000-8000-000000000002';
  v_instructor uuid := '10000000-0000-4000-8000-000000000003';
  v_learner uuid := '10000000-0000-4000-8000-000000000004';
  v_platform_admin uuid := '10000000-0000-4000-8000-000000000005';
  v_question uuid;
  v_version uuid;
  v_category uuid;
  v_template uuid;
  v_session uuid;
  v_options jsonb := '[{"option_key":"A","option_text":"Synthetic A","is_correct":true},{"option_key":"B","option_text":"Synthetic B","is_correct":false}]'::jsonb;
  v_role uuid;
begin
  -- Fixtures must already exist; this script must not manufacture auth.users or bypass
  -- the project's auth bootstrap. Fixture IDs are documented for the local seed only.
  if not exists(select 1 from auth.users where id=v_school_owner)
    or not exists(select 1 from auth.users where id=v_school_admin)
    or not exists(select 1 from auth.users where id=v_instructor)
    or not exists(select 1 from auth.users where id=v_learner)
    or not exists(select 1 from auth.users where id=v_platform_admin) then
    raise exception 'Missing synthetic auth fixture identities; run isolated test seed first';
  end if;
  select id into v_version from public.content_versions where status in ('draft','review') order by created_at limit 1;
  select id into v_category from public.content_categories where is_active order by created_at limit 1;
  if v_version is null or v_category is null then
    raise exception 'Missing draft content version or active category fixture';
  end if;
  select id into v_question from public.questions where content_version_id=v_version limit 1;
  select id into v_template from public.test_templates where content_version_id=v_version limit 1;
  select id into v_session from public.test_sessions where learner_user_id=v_learner limit 1;
  if v_question is null or v_template is null or v_session is null then
    raise exception 'Missing question, template or learner session fixtures; seed all required records';
  end if;

  foreach v_role in array array[v_school_owner,v_school_admin,v_instructor] loop
    perform set_config('request.jwt.claim.sub',v_role::text,true);
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_role,'role','authenticated')::text,true);

    -- RLS and grants must reject direct writes. Catch only privilege/RLS denial;
    -- other errors (bad fixture, constraint, missing relation) are not accepted as proof.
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
      perform public.k53_admin_update_question(v_question,'SEC-EDIT','Tampered','',[{"option_key":"A","option_text":"A","is_correct":true},{"option_key":"B","option_text":"B","is_correct":false},{"option_key":"C","option_text":"C","is_correct":false},{"option_key":"D","option_text":"D","is_correct":false}]::jsonb);
      raise exception 'SECURITY FAIL: school role called question authoring RPC';
    exception when insufficient_privilege then null; end;
  end loop;

  -- Positive control: admin identity should satisfy the role helper. This does
  -- not perform a content write; it checks the identity fixture is correctly provisioned.
  perform set_config('request.jwt.claim.sub',v_platform_admin::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_platform_admin,'role','authenticated')::text,true);
  if not private.is_platform_admin() then
    raise exception 'Platform admin fixture is not authorized; positive control failed';
  end if;
end $$;

rollback;
