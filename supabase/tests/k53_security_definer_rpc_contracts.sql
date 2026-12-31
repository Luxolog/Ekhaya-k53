-- SECURITY DEFINER RPC access guard regression contract.
-- Runs only against disposable PostgreSQL after migration replay; never live Supabase.
begin;

do $contract$
declare
  v_name text;
  v_signature text;
  v_definition text;
  v_oid oid;
  v_public_execute boolean;
  v_admin_functions text[] := array[
    'k53_admin_create_question',
    'k53_admin_create_test_template',
    'k53_admin_find_question_duplicates',
    'k53_admin_get_question_answer_key',
    'k53_admin_publish_content_version',
    'k53_admin_publish_test_template',
    'k53_admin_record_question_import',
    'k53_admin_review_question',
    'k53_admin_set_school_status',
    'k53_admin_update_question'
  ];
begin
  foreach v_name in array v_admin_functions loop
    select p.oid, pg_get_function_identity_arguments(p.oid), pg_get_functiondef(p.oid)
      into v_oid, v_signature, v_definition
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=v_name and p.prosecdef;

    if v_oid is null then
      raise exception 'FAIL: expected SECURITY DEFINER admin RPC % missing',v_name;
    end if;
    if v_definition not ilike '%auth.uid()%' or v_definition not ilike '%private.is_platform_admin()%' then
      raise exception 'FAIL: admin RPC % lacks explicit authenticated platform-admin authorization',v_name;
    end if;
    if has_function_privilege('anon',v_oid,'EXECUTE') then
      raise exception 'FAIL: admin RPC % is executable by anon',v_name;
    end if;
    select exists (
      select 1 from pg_proc p,
        lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
      where p.oid=v_oid and a.grantee=0 and a.privilege_type='EXECUTE'
    ) into v_public_execute;
    if v_public_execute then
      raise exception 'FAIL: admin RPC % is executable by PUBLIC',v_name;
    end if;
    if not has_function_privilege('authenticated',v_oid,'EXECUTE') then
      raise exception 'FAIL: authenticated platform admin cannot invoke expected admin RPC %',v_name;
    end if;
  end loop;

  -- The public wrapper enforces the current-device lease; the renamed
  -- privileged implementation retains learner ownership and submitted-state checks.
  select p.oid, pg_get_functiondef(p.oid) into v_oid,v_definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='k53_get_test_review'
    and pg_get_function_identity_arguments(p.oid)='p_session_id uuid' and p.prosecdef;
  if v_oid is null or position('k53_current_device_session_valid' in lower(v_definition))=0
    or position('k53_get_test_review_unchecked' in lower(v_definition))=0 then
    raise exception 'FAIL: exposed test review RPC lacks device guard or protected implementation call';
  end if;

  select p.oid, pg_get_functiondef(p.oid) into v_oid,v_definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='k53_get_test_review_unchecked'
    and pg_get_function_identity_arguments(p.oid)='p_session_id uuid' and p.prosecdef;
  if v_oid is null or position('auth.uid' in lower(v_definition))=0
    or position('learner_user_id' in lower(v_definition))=0
    or position('submitted' in lower(v_definition))=0 then
    raise exception 'FAIL: protected test review implementation lacks learner ownership and submitted-session checks';
  end if;
  if has_function_privilege('anon',v_oid,'EXECUTE') then
    raise exception 'FAIL: completed test review RPC is executable by anon';
  end if;
  select exists (
    select 1 from pg_proc p,
      lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
    where p.oid=v_oid and a.grantee=0 and a.privilege_type='EXECUTE'
  ) into v_public_execute;
  if v_public_execute then
    raise exception 'FAIL: completed test review RPC is executable by PUBLIC';
  end if;

  -- The exposed submit wrapper requires a valid device lease and delegates
  -- to the protected implementation, which enforces learner ownership and row locking.
  select p.oid, pg_get_functiondef(p.oid) into v_oid,v_definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='k53_submit_test'
    and pg_get_function_identity_arguments(p.oid)='p_session_id uuid, p_answers jsonb' and p.prosecdef;
  if v_oid is null or position('k53_current_device_session_valid' in lower(v_definition))=0
    or position('k53_submit_test_unchecked' in lower(v_definition))=0 then
    raise exception 'FAIL: exposed submit RPC lacks device guard or protected implementation call';
  end if;
  if has_function_privilege('anon',v_oid,'EXECUTE') then
    raise exception 'FAIL: submit RPC is executable by anon';
  end if;
  select exists (
    select 1 from pg_proc p,
      lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
    where p.oid=v_oid and a.grantee=0 and a.privilege_type='EXECUTE'
  ) into v_public_execute;
  if v_public_execute then
    raise exception 'FAIL: submit RPC is executable by PUBLIC';
  end if;

  select p.oid, pg_get_functiondef(p.oid) into v_oid,v_definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='k53_submit_test_unchecked'
    and pg_get_function_identity_arguments(p.oid)='p_session_id uuid, p_answers jsonb' and p.prosecdef;
  if v_oid is null or v_definition not ilike '%auth.uid()%'
    or v_definition not ilike '%learner_user_id%'
    or v_definition not ilike '%for update%' then
    raise exception 'FAIL: protected submit implementation lacks authenticated learner ownership/locking checks';
  end if;
  if has_function_privilege('anon',v_oid,'EXECUTE') then
    raise exception 'FAIL: protected submit implementation is executable by anon';
  end if;
  select exists (
    select 1 from pg_proc p,
      lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
    where p.oid=v_oid and a.grantee=0 and a.privilege_type='EXECUTE'
  ) into v_public_execute;
  if v_public_execute then
    raise exception 'FAIL: protected submit implementation is executable by PUBLIC';
  end if;

  -- School-scoped test content must not be exposed to learners outside the school.
  select p.oid, pg_get_functiondef(p.oid) into v_oid,v_definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='k53_get_school_test_templates' and p.prosecdef;
  if v_oid is not null and (v_definition not ilike '%school_memberships%' or v_definition not ilike '%status%active%') then
    raise exception 'FAIL: school test listing RPC lacks active school membership checks';
  end if;

  raise notice 'PASS: exposed SECURITY DEFINER admin, review and submit RPC authorization contracts';
end;
$contract$;

rollback;
