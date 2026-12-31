-- Guardrail contract for the intended branch security baseline.
-- Runs only after full repository migration replay in disposable PostgreSQL.
-- This does not query or modify live Supabase.
begin;

do $contract$
declare
  v_count integer;
  v_using text;
  v_check text;
  v_expr text;
begin
  if to_regclass('public.school_test_learner_assignments') is null then
    raise exception 'FAIL: learner-level test assignment table missing after migration replay';
  end if;

  select count(*) into v_count from pg_policies
  where schemaname='public' and tablename='school_test_learner_assignments'
    and policyname in ('school_test_learner_assignments_select',
                        'school_test_learner_assignments_insert_manager',
                        'school_test_learner_assignments_delete_manager');
  if v_count<>3 then raise exception 'FAIL: learner assignment RLS policies incomplete'; end if;

  select coalesce(with_check,'') into v_expr from pg_policies
  where schemaname='public' and tablename='school_test_learner_assignments'
    and policyname='school_test_learner_assignments_insert_manager';
  if v_expr not like '%can_manage_school%'
    or v_expr not like '%assigned_by%'
    or v_expr not like '%school_memberships%'
    or v_expr not like '%test_templates%'
    or v_expr not like '%school_id%'
    or v_expr not like '%status%'
    or v_expr not like '%published%' then
    raise exception 'FAIL: assignment insert policy lacks manager, actor, active learner and published school test checks';
  end if;

  select coalesce(qual,'') , coalesce(with_check,'')
    into v_using,v_check
  from pg_policies
  where schemaname='public' and tablename='school_memberships'
    and policyname='school_memberships_update_manager';
  if v_using = '' or v_check = '' then
    raise exception 'FAIL: expected membership update policy missing or lacks USING/WITH CHECK; USING=%, CHECK=%', v_using, v_check;
  end if;
  if position('user_id <>' in v_using)=0
    or position('role <>' in v_using)=0
    or position('school_owner' in v_using)=0
    or position('user_id <>' in v_check)=0
    or position('ANY' in v_check)=0
    or position('instructor' in v_check)=0
    or position('learner' in v_check)=0 then
    raise exception 'FAIL: membership update policy expression unexpected; USING=%, CHECK=%', v_using, v_check;
  end if;

  select count(*) into v_count from pg_policies
  where schemaname='public' and tablename='test_sessions'
    and policyname='sessions_instructor_assignment_guard'
    and permissive='RESTRICTIVE';
  if v_count<>1 then raise exception 'FAIL: restrictive instructor-to-learner session guard missing'; end if;

  -- Shared question/option/media policies must exclude school-scoped content
  -- versions even when the question row itself has school_id NULL.
  select coalesce(qual,'') into v_expr from pg_policies
  where schemaname='public' and tablename='questions'
    and policyname='questions_read_published_or_admin';
  if v_expr not like '%school_id IS NULL%' or v_expr not like '%content_versions%' then
    raise exception 'FAIL: shared question SELECT policy does not exclude school-scoped content versions';
  end if;
  select coalesce(qual,'') into v_expr from pg_policies
  where schemaname='public' and tablename='question_options'
    and policyname='question_options_read_published_or_admin';
  if v_expr not like '%school_id IS NULL%' or v_expr not like '%content_versions%' then
    raise exception 'FAIL: shared option SELECT policy does not exclude school-scoped content versions';
  end if;
  select coalesce(qual,'') into v_expr from pg_policies
  where schemaname='public' and tablename='question_media'
    and policyname='question_media_read_published_or_admin';
  if v_expr not like '%school_id IS NULL%' or v_expr not like '%content_versions%' then
    raise exception 'FAIL: shared media SELECT policy does not exclude school-scoped content versions';
  end if;

  -- Direct assignment writes and learner reads must respect school lifecycle.
  select coalesce(with_check,'') into v_expr from pg_policies
  where schemaname='public' and tablename='school_test_learner_assignments'
    and policyname='school_test_learner_assignments_insert_manager';
  if v_expr not like '%schools%' or v_expr not like '%status%'
    or v_expr not like '%active%' then
    raise exception 'FAIL: direct assignment INSERT policy does not require active school';
  end if;

  -- The public entrypoint is now a device-lease guard wrapper. Confirm it
  -- delegates to the original hardened implementation, then inspect that
  -- implementation for the school lifecycle and learner membership checks.
  select pg_get_functiondef('public.k53_start_test_session(uuid)'::regprocedure) into v_expr;
  if v_expr not like '%k53_current_device_session_valid%'
    or v_expr not like '%k53_start_test_session_unchecked%' then
    raise exception 'FAIL: generic test start RPC does not enforce device lease and delegate to hardened logic';
  end if;
  select regexp_replace(pg_get_functiondef('public.k53_start_test_session_unchecked(uuid)'::regprocedure), '[[:space:]]+', '', 'g') into v_expr;
  if v_expr not like '%public.schools%' or v_expr not like '%status%'
    or v_expr not like '%school_memberships%' or v_expr not like '%role=''learner''%'
    or v_expr not like '%status=''active''%' then
    raise exception 'FAIL: unchecked generic test start implementation lacks active school and learner membership checks';
  end if;

  select coalesce(qual,'') into v_expr from pg_policies
  where schemaname='public' and tablename='test_templates'
    and policyname='test_templates_read_published_or_admin';
  if v_expr not like '%school_memberships%' or v_expr not like '%schools%'
    or v_expr not like '%active%' or v_expr not like '%learner%' then
    raise exception 'FAIL: learner assignment content policy lacks active school/membership revalidation';
  end if;

  -- Session creation must rely on the generic RPC's lifecycle/membership checks;
  -- the school wrapper must not create a session then patch tenant scope afterward.
  select pg_get_functiondef('public.k53_start_school_test_session(uuid,uuid)'::regprocedure) into v_expr;
  if v_expr not like '%k53_start_test_session%'
    or v_expr not like '%test_sessions%school_id%'
    or v_expr not like '%scope validation failed%' then
    raise exception 'FAIL: school start wrapper must validate the generic RPC session scope';
  end if;

  -- Invitation acceptance must serialize school capacity checks and enforce role caps.
  select pg_get_functiondef('public.k53_accept_school_invitation(text,uuid,text)'::regprocedure) into v_expr;
  if v_expr not like '%for update%' or v_expr not like '%role=''instructor''%'
    or v_expr not like '%v_count>=2%' or v_expr not like '%role=''school_admin''%'
    or v_expr not like '%v_count>=1%' then
    raise exception 'FAIL: invitation acceptance does not enforce school team capacity under lock';
  end if;

  if to_regprocedure('public.k53_school_assign_test_to_learner(uuid,uuid,uuid)') is null
    or to_regprocedure('public.k53_start_school_test_session(uuid,uuid)') is null then
    raise exception 'FAIL: school learner assignment/session RPCs missing';
  end if;
end;
$contract$;

rollback;
