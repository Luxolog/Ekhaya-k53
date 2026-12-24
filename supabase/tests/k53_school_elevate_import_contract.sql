-- School-owned Elevate import draft RPC authorization and tenant-boundary contract.
-- Runs on disposable PostgreSQL after migration replay; never live Supabase.
begin;

do $contract$
declare v_oid oid; v_definition text; v_public_execute boolean;
begin
 select p.oid,pg_get_functiondef(p.oid) into v_oid,v_definition
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public'
   and p.proname='k53_school_create_imported_question_draft'
   and pg_get_function_identity_arguments(p.oid)=
    'p_school_id uuid, p_content_version_id uuid, p_category_id uuid, p_question_code text, p_prompt text, p_explanation text, p_source_reference text, p_options jsonb'
   and p.prosecdef;

 if v_oid is null then raise exception 'FAIL: secure school import draft RPC missing'; end if;
 if v_definition not ilike '%auth.uid()%' or v_definition not ilike '%private.can_manage_school(p_school_id)%'
   then raise exception 'FAIL: RPC must authenticate caller and require manager membership in requested school'; end if;
 if v_definition not ilike '%content_versions%' or v_definition not ilike '%school_id=p_school_id%'
   then raise exception 'FAIL: RPC must verify draft content version belongs to target school'; end if;
 if v_definition not ilike '%status=''draft''%' then
   raise exception 'FAIL: imported questions must remain drafts'; end if;
 if v_definition ilike '%question_answer_keys%' then
   raise exception 'FAIL: import draft RPC must not write unverified answer keys'; end if;
 if has_function_privilege('anon',v_oid,'EXECUTE') then
   raise exception 'FAIL: school import RPC is executable by anon'; end if;
 select exists(select 1 from pg_proc p,lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
   where p.oid=v_oid and a.grantee=0 and a.privilege_type='EXECUTE') into v_public_execute;
 if v_public_execute then raise exception 'FAIL: school import RPC is executable by PUBLIC'; end if;
 if not has_function_privilege('authenticated',v_oid,'EXECUTE') then
   raise exception 'FAIL: authenticated school manager cannot call the import RPC'; end if;
 raise notice 'PASS: school Elevate import draft authorization, tenant ownership and answer-key safeguards';
end;
$contract$;

rollback;
