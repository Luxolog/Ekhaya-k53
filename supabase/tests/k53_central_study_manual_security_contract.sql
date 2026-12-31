-- Read-only contract checks for central study manual permissions and tenant isolation.
-- Run only after migration replay in a disposable PostgreSQL test database.
begin;
do $contract$
declare v_expr text; v_check text; v_count integer;
begin
  if to_regclass('public.study_manuals') is null or to_regclass('public.study_manual_chapters') is null
    or to_regclass('public.school_study_manual_assignments') is null
    or to_regclass('public.learner_study_progress') is null then
    raise exception 'FAIL: central manual schema incomplete';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.study_manuals'::regclass)
    or not (select relrowsecurity from pg_class where oid='public.study_manual_chapters'::regclass)
    or not (select relrowsecurity from pg_class where oid='public.school_study_manual_assignments'::regclass)
    or not (select relrowsecurity from pg_class where oid='public.learner_study_progress'::regclass) then
    raise exception 'FAIL: central manual tables require RLS';
  end if;
  select qual into v_expr from pg_policies where schemaname='public' and tablename='study_manuals' and policyname='study_manuals_assigned_read';
  if v_expr is null or v_expr not ilike '%rights_status%' or v_expr not ilike '%school_study_manual_assignments%' or v_expr not ilike '%school_memberships%' then
    raise exception 'FAIL: manual read policy must require cleared rights, assignment and active same-school membership';
  end if;
  select qual into v_expr from pg_policies where schemaname='public' and tablename='study_manual_chapters' and policyname='study_chapters_assigned_read';
  if v_expr is null or v_expr not ilike '%m.rights_status%' or v_expr not ilike '%study_manuals%' or v_expr not ilike '%school_study_manual_assignments%' then
    raise exception 'FAIL: chapter read policy must explicitly require cleared manual rights and assignment';
  end if;
  select qual into v_expr from pg_policies where schemaname='public' and tablename='study_manual_assets' and policyname='study_assets_assigned_read';
  if v_expr is null or v_expr not ilike '%m.rights_status%' or v_expr not ilike '%study_manual_assets.rights_status%' or v_expr not ilike '%study_manual_chapters%' or v_expr not ilike '%school_study_manual_assignments%' then
    raise exception 'FAIL: asset read policy must explicitly require cleared manual and asset rights plus assignment';
  end if;
  select with_check into v_check from pg_policies where schemaname='public' and tablename='learner_study_progress' and policyname='learner_study_progress_self_manage';
  if v_check is null or v_check not ilike '%learner_user_id%' or v_check not ilike '%school_memberships%' or v_check not ilike '%school_study_manual_assignments%' or v_check not ilike '%study_manual_chapters%' or v_check not ilike '%rights_status%' then
    raise exception 'FAIL: learner progress writes must validate learner, school, assignment and published chapter';
  end if;
  if has_table_privilege('anon','public.study_manuals','SELECT') or has_table_privilege('anon','public.study_manual_chapters','SELECT') or has_table_privilege('anon','public.learner_study_progress','SELECT') then
    raise exception 'FAIL: anonymous access granted to private learner manual/progress tables';
  end if;
  if has_table_privilege('authenticated','public.study_manuals','INSERT') or has_table_privilege('authenticated','public.study_manuals','UPDATE') or has_table_privilege('authenticated','public.study_manuals','DELETE') or has_table_privilege('authenticated','public.study_manual_chapters','INSERT') or has_table_privilege('authenticated','public.study_manual_chapters','UPDATE') or has_table_privilege('authenticated','public.study_manual_chapters','DELETE') then
    raise exception 'FAIL: authenticated users must not directly mutate central canonical manual/chapter content';
  end if;
  if has_table_privilege('authenticated','public.school_study_manual_assignments','UPDATE') or has_table_privilege('authenticated','public.school_study_manual_assignments','DELETE') then
    raise exception 'FAIL: unexpected assignment table update/delete grants; verify intended manager flow';
  end if;
end;
$contract$;
rollback;
