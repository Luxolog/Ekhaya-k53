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
    or v_expr not like '%school_test_templates%'
    or v_expr not like '%published%' then
    raise exception 'FAIL: assignment insert policy lacks manager, actor, active learner and published school test checks';
  end if;

  select coalesce(qual,'') , coalesce(with_check,'')
    into v_using,v_check
  from pg_policies
  where schemaname='public' and tablename='school_memberships'
    and policyname='school_memberships_update_manager';
  if v_using not like '%user_id <>%'
    or v_using not like '%role <>%'
    or v_using not like '%school_owner%'
    or v_check not like '%user_id <>%'
    or v_check not like '%role in%'
    or v_check not like '%school_admin%'
    or v_check not like '%instructor%'
    or v_check not like '%learner%' then
    raise exception 'FAIL: membership update policy lacks self/owner and role allowlist protections';
  end if;

  select count(*) into v_count from pg_policies
  where schemaname='public' and tablename='test_sessions'
    and policyname='sessions_instructor_assignment_guard'
    and permissive='RESTRICTIVE';
  if v_count<>1 then raise exception 'FAIL: restrictive instructor-to-learner session guard missing'; end if;

  if to_regprocedure('public.k53_school_assign_test_to_learner(uuid,uuid,uuid)') is null
    or to_regprocedure('public.k53_start_school_test_session(uuid,uuid)') is null then
    raise exception 'FAIL: school learner assignment/session RPCs missing';
  end if;
end;
$contract$;

rollback;
