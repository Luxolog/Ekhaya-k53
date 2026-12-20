-- Ekhaya K53 production reconciliation preflight
-- READ ONLY: run against the linked Supabase SQL editor and share the results for review.
-- Do not run any ALTER/CREATE/INSERT/UPDATE/DELETE/GRANT/REVOKE statements from this file.
-- Project expected: uokpkonbobxsmhfkdxug (ekhaya-k53-platform)

-- 1) Migration ledger: exact entries relevant to branch/live mismatch
select version, name
from supabase_migrations.schema_migrations
where version in (
  '20261215175005',
  '20261215175029',
  '20261219183232',
  '20261219190000',
  '20261219191000'
)
order by version;

-- 2) Required object presence and column definitions
select table_schema, table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public'
  and table_name in (
    'schools','school_memberships','school_test_templates',
    'test_templates','test_template_questions','school_test_learner_assignments',
    'test_sessions','test_submissions','questions','question_options',
    'question_media','content_versions'
  )
order by table_name, ordinal_position;

-- 3) FK constraints, indexes, and uniqueness around school and learner test assignment
select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where connamespace='public'::regnamespace
  and conrelid in (
    'public.schools'::regclass,
    'public.school_memberships'::regclass,
    'public.school_test_templates'::regclass,
    'public.test_templates'::regclass,
    'public.school_test_learner_assignments'::regclass
  )
order by table_name::text, conname;

select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname='public'
  and tablename in ('school_memberships','school_test_templates','test_templates','school_test_learner_assignments')
order by tablename, indexname;

-- 4) Complete policies on affected tables (include permissive/restrictive and command)
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname='public'
  and tablename in (
    'school_memberships','school_test_learner_assignments',
    'school_test_templates','test_templates','test_template_questions',
    'content_versions','questions','question_options','question_media',
    'test_sessions','test_submissions'
  )
order by tablename, cmd, policyname;

-- 5) Table and sequence grants: review all operations, do not blanket-revoke
select table_schema, table_name, grantee, privilege_type, is_grantable
from information_schema.role_table_grants
where table_schema='public'
  and grantee in ('anon','authenticated','service_role')
  and table_name in (
    'school_memberships','school_test_learner_assignments',
    'school_test_templates','test_templates','test_template_questions',
    'content_versions','questions','question_options','question_media',
    'test_sessions','test_submissions'
  )
order by table_name, grantee, privilege_type;

-- 6) Functions/RPC signatures, owner, security-definer flag, search_path and ACL
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as returns,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       pg_get_userbyid(p.proowner) as owner,
       p.oid::regprocedure as signature,
       p.proacl as acl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','private')
  and p.proname in (
    'can_manage_school','is_platform_admin','k53_school_assign_test_to_learner',
    'k53_start_school_test_session','k53_start_test_session','rls_auto_enable'
  )
order by n.nspname, p.proname, arguments;

-- 7) Broad API-role privileges on public tables (diagnostic, not automatic revoke list)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema='public'
  and grantee in ('anon','authenticated')
  and privilege_type in ('TRUNCATE','TRIGGER','REFERENCES','INSERT','UPDATE','DELETE','SELECT')
order by table_name, grantee, privilege_type;

-- 8) Storage/API configuration is deliberately not queried or changed here.
-- Do not paste secrets, service-role keys, auth tokens, or user PII into the report.
