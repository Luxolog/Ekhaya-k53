-- Read-only database contract checks for the installed K53 release.
-- Run after applying the approved migrations with:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_database_contracts.sql
-- This script does not create or modify data or schema objects.

do $$
declare
  v_create_template text;
  v_publish_template text;
  v_create_question text;
  v_review_question text;
  v_trigger_function regprocedure;
  v_trigger_config text;
  v_policy_qual text;
  v_policy_check text;
  v_policy_count integer;
begin
  select pg_get_functiondef(
    'public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[])'::regprocedure
  ) into v_create_template;

  select pg_get_functiondef(
    'public.k53_admin_publish_test_template(uuid)'::regprocedure
  ) into v_publish_template;

  select pg_get_functiondef(
    'public.k53_admin_create_question(uuid,uuid,text,text,text,jsonb)'::regprocedure
  ) into v_create_question;

  select pg_get_functiondef(
    'public.k53_admin_review_question(uuid,boolean)'::regprocedure
  ) into v_review_question;

  if v_create_template !~* 'cardinality\s*\(p_question_ids\)\s*<\s*1'
     or v_create_template !~* 'cardinality\s*\(p_question_ids\)\s*>\s*70' then
    raise exception 'FAIL: template creation must enforce 1–70 questions';
  end if;

  if v_publish_template !~* 'v_total\s*<\s*1'
     or v_publish_template !~* 'v_total\s*>\s*70' then
    raise exception 'FAIL: template publication must enforce 1–70 questions';
  end if;

  if v_create_question !~* 'v_correct\s*<>\s*1' then
    raise exception 'FAIL: manual question creation must require exactly one correct answer';
  end if;

  if v_review_question !~* 'v_key_count\s*<>\s*1' then
    raise exception 'FAIL: question approval must require exactly one verified answer key';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.question_media'::regclass
      and conname = 'question_media_question_option_fkey'
      and contype = 'f'
  ) then
    raise exception 'FAIL: question media must support its optional answer-option relationship';
  end if;


  -- Transactional option-media cleanup must be durable and private.
  if to_regclass('private.k53_option_media_storage_cleanup') is null then
    raise exception 'FAIL: private option-media cleanup queue is missing';
  end if;

  if has_table_privilege('anon','private.k53_option_media_storage_cleanup','SELECT')
     or has_table_privilege('authenticated','private.k53_option_media_storage_cleanup','SELECT')
     or has_table_privilege('authenticated','private.k53_option_media_storage_cleanup','INSERT')
     or has_table_privilege('authenticated','private.k53_option_media_storage_cleanup','DELETE') then
    raise exception 'FAIL: option-media cleanup queue must not be directly accessible to API roles';
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='question_options'
      and t.tgname='k53_queue_option_media_storage_cleanup'
      and not t.tgisinternal and (t.tgtype & 2)=2 and (t.tgtype & 8)=8
  ) then
    raise exception 'FAIL: option deletion must trigger transactional media cleanup capture';
  end if;

  select p.oid::regprocedure,p.proconfig::text
    into v_trigger_function,v_trigger_config
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname='k53_queue_option_media_storage_cleanup';

  if v_trigger_function is null or not exists (
    select 1 from pg_proc p
    where p.oid=v_trigger_function and p.prosecdef
      and p.proconfig @> array['search_path=""']
  ) then
    raise exception 'FAIL: cleanup trigger function must be SECURITY DEFINER with empty search_path';
  end if;

  if not exists (
    select 1 from pg_proc p
    where p.oid='public.k53_admin_list_pending_option_media_cleanup(uuid)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not exists (select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE')
  ) then
    raise exception 'FAIL: pending cleanup RPC must be admin-guarded SECURITY DEFINER with empty search_path and authenticated-only execution';
  end if;

  if not exists (
    select 1 from pg_proc p
    where p.oid='public.k53_admin_complete_option_media_cleanup(uuid)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not exists (select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE')
  ) then
    raise exception 'FAIL: cleanup acknowledgement RPC privilege contract is invalid';
  end if;

  -- Membership role hardening must block self-promotion and promotion to owner.
  select qual,with_check into v_policy_qual,v_policy_check
  from pg_policies
  where schemaname='public' and tablename='school_memberships'
    and policyname='school_memberships_update_manager';
  if v_policy_qual is null or v_policy_check is null
     or v_policy_qual not ilike '%user_id <>%'
     or v_policy_qual not ilike '%school_owner%'
     or v_policy_check not ilike '%user_id <>%'
     or v_policy_check not ilike '%is_platform_admin%'
     or v_policy_check not ilike '%instructor%'
     or v_policy_check not ilike '%learner%'
     or v_policy_check ilike '%role in%school_admin%' then
    raise exception 'FAIL: school membership update policy must block self-updates and restrict assignable roles';
  end if;

  -- School status and ownership stay platform-controlled; managers may edit profile columns only.
  if has_table_privilege('authenticated','public.schools','UPDATE')
     or not has_column_privilege('authenticated','public.schools','name','UPDATE')
     or not has_column_privilege('authenticated','public.schools','branding','UPDATE')
     or has_column_privilege('authenticated','public.schools','status','UPDATE')
     or has_column_privilege('authenticated','public.schools','owner_user_id','UPDATE') then
    raise exception 'FAIL: school update grants must exclude status and ownership while allowing profile fields';
  end if;

  if not exists (
    select 1 from pg_proc p
    where p.oid='public.k53_admin_set_school_status(uuid,text)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not exists (select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE')
  ) then
    raise exception 'FAIL: school status RPC must be SECURITY DEFINER, empty-search-path and authenticated-only';
  end if;

  -- Instructor assignments are school-scoped and cannot be edited in place by API users.
  select qual,with_check into v_policy_qual,v_policy_check
  from pg_policies
  where schemaname='public' and tablename='school_instructor_learners'
    and policyname='school_instructor_learners_manage';
  if v_policy_qual is null or v_policy_check is null
     or v_policy_qual not ilike '%can_manage_school%'
     or v_policy_check not ilike '%can_manage_school%'
     or v_policy_check not ilike '%school_id%' then
    raise exception 'FAIL: instructor assignment writes must be constrained to school managers and school scope';
  end if;

  -- Instructor access must be explicitly assignment-scoped, not school-wide.
  select qual into v_policy_qual
  from pg_policies
  where schemaname='public' and tablename='test_sessions'
    and policyname='sessions_select_learner_school_or_admin';
  if v_policy_qual is null or v_policy_qual not ilike '%school_instructor_learners%'
     or v_policy_qual not ilike '%instructor_user_id%' then
    raise exception 'FAIL: instructor session visibility must require an explicit learner assignment';
  end if;

  select qual into v_policy_qual
  from pg_policies
  where schemaname='public' and tablename='test_answers'
    and policyname='answers_select_learner_school_or_admin';
  if v_policy_qual is null or v_policy_qual not ilike '%school_instructor_learners%'
     or v_policy_qual not ilike '%instructor_user_id%' then
    raise exception 'FAIL: instructor answer visibility must require an explicit learner assignment';
  end if;

  -- Invitations are readable only by school managers/platform admins; direct writes are revoked.
  select count(*) into v_policy_count
  from pg_policies
  where schemaname='public' and tablename='school_invitations'
    and policyname='school_invitations_manager_read' and cmd='SELECT';
  if v_policy_count <> 1
     or has_table_privilege('authenticated','public.school_invitations','INSERT')
     or has_table_privilege('authenticated','public.school_invitations','UPDATE')
     or has_table_privilege('authenticated','public.school_invitations','DELETE')
     or has_table_privilege('anon','public.school_invitations','SELECT') then
    raise exception 'FAIL: school invitation table grants/policy are too broad';
  end if;

  -- Instructor assignment table access is explicitly granted, while RLS scopes every row.
  if not has_table_privilege('authenticated','public.school_instructor_learners','SELECT')
     or not has_table_privilege('authenticated','public.school_instructor_learners','INSERT')
     or not has_table_privilege('authenticated','public.school_instructor_learners','DELETE')
     or has_table_privilege('authenticated','public.school_instructor_learners','UPDATE')
     or has_table_privilege('anon','public.school_instructor_learners','SELECT')
     or has_table_privilege('anon','public.school_instructor_learners','INSERT')
     or has_table_privilege('anon','public.school_instructor_learners','DELETE') then
    raise exception 'FAIL: instructor assignment grants must be limited to authenticated select/insert/delete and protected by RLS';
  end if;

  -- School test assignments are visible to active members, but table operations are explicitly least-privilege.
  if not has_table_privilege('authenticated','public.school_test_templates','SELECT')
     or not has_table_privilege('authenticated','public.school_test_templates','INSERT')
     or not has_table_privilege('authenticated','public.school_test_templates','DELETE')
     or has_table_privilege('authenticated','public.school_test_templates','UPDATE')
     or has_table_privilege('anon','public.school_test_templates','SELECT')
     or has_table_privilege('anon','public.school_test_templates','INSERT')
     or has_table_privilege('anon','public.school_test_templates','DELETE') then
    raise exception 'FAIL: school test assignment grants must be limited to authenticated select/insert/delete and protected by RLS';
  end if;

  -- Invitation metadata is manager-readable; the stored token verifier and write paths remain server-only.
  if has_table_privilege('authenticated','public.school_invitations','SELECT')
     or has_table_privilege('authenticated','public.school_invitations','INSERT')
     or has_table_privilege('authenticated','public.school_invitations','UPDATE')
     or has_table_privilege('authenticated','public.school_invitations','DELETE')
     or has_column_privilege('authenticated','public.school_invitations','token_hash','SELECT')
     or not has_column_privilege('authenticated','public.school_invitations','email','SELECT')
     or has_column_privilege('anon','public.school_invitations','email','SELECT')
     or has_function_privilege('authenticated','public.k53_accept_school_invitation(text,uuid,text)','EXECUTE')
     or not has_function_privilege('service_role','public.k53_accept_school_invitation(text,uuid,text)','EXECUTE') then
    raise exception 'FAIL: invitation metadata/token/function privileges are not least-privilege';
  end if;

  raise notice 'PASS: K53 database contracts — authoring, 1–70 limits, option media, transactional cleanup queue, membership hardening, instructor scope, invitation grants and token privacy, instructor assignment grants and school test assignment grants.';
end;
$$;


-- Regression: the saved-question editor must support the same 2–6 option
-- range as manual authoring and document imports, and persist verified keys.
do $$
declare
  v_update_question text;
begin
  select pg_get_functiondef(
    'public.k53_admin_update_question(uuid,text,text,text,jsonb)'::regprocedure
  ) into v_update_question;

  if v_update_question !~* 'v_option_count\s*<\s*2'
     or v_update_question !~* 'v_option_count\s*>\s*6'
     or v_update_question !~* 'Exactly one option must be marked as correct'
     or v_update_question !~* 'delete from public\.question_options'
     or v_update_question !~* 'on conflict\s*\(question_id,option_key\)\s*do update'
     or v_update_question !~* 'private\.question_answer_keys' then
    raise exception 'FAIL: saved-question update must accept 2–6 sequential options and persist the correct answer key';
  end if;
end;
$$;
