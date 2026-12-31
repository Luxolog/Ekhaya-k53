# K53 Live Grants Snapshot — Read-Only Role/Operation Review (2026-12-23)

Repository: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Evidence: read-only query of `information_schema.table_privileges` and `information_schema.routine_privileges` for public schema grantees anon, authenticated and service_role on 2026-12-23.
Safety: no grants, policies, functions, data, migration ledger, Auth settings or deployment changed.

## Snapshot findings

### 1. Anon has broad non-DML table-level privileges

Across the inspected public tables, `anon` repeatedly holds `REFERENCES`, `TRIGGER` and `TRUNCATE`. The same pattern appears on school, membership, profile, platform-role, test/content and learner/session-related tables. The snapshot did not show anon SELECT/INSERT/UPDATE/DELETE on platform_user_roles, but that does not make the extra table privileges appropriate.

### 2. Authenticated holds excess-looking table privileges alongside app access

The result includes authenticated SELECT and selected INSERT/UPDATE/DELETE privileges used by application flows, but also repeated `REFERENCES`, `TRIGGER` and `TRUNCATE` on many public tables. Examples include content_categories, content_versions, platform_user_roles, profiles, question_media/options/questions, school_memberships, schools, test_template_questions and test_templates.

This is an ACL risk signal. It is not proof that every grant is exploitable through the app's normal PostgREST routes, nor does it establish which grants are safe to remove without a caller/dependency review.

### 3. Service role has broad elevated table privileges

Service_role also shows repeated `REFERENCES`, `TRIGGER` and `TRUNCATE` in the reported public-table ACL snapshot. Supabase service_role is privileged and commonly bypasses RLS; the exact grant source/default ACL and role inheritance must be checked before treating any particular row as independently meaningful or proposing revocation.

### 4. Public K53 SECURITY DEFINER RPCs are executable by authenticated

The routine privilege snapshot lists authenticated EXECUTE on inspected K53 admin and learner RPCs, including:
- question/template creation, duplicate search, question review/update/import;
- content/template publish;
- answer-key retrieval;
- school-status administration;
- test review/start/submit.

The snapshot did not report anon EXECUTE for these listed functions. Function-level access still needs body authorization and complete ACL checks; authenticated EXECUTE alone is not proof of bypass if the function checks platform roles. Answer-key retrieval must remain restricted to platform administrators.

## Limitations of this snapshot

- This is a role/operation evidence snapshot, not a complete PostgreSQL ACL export. It does not cover every schema, sequence, column, default ACL, role membership, ownership, PUBLIC grant, inherited privilege, RLS policy, trigger or function configuration.
- The connector output truncates some routine specific names/signatures; fetch exact signatures from pg_proc/pg_get_function_identity_arguments before a proposed grant change.
- No ACLs were changed. Do not apply blanket REVOKE statements based on this report.
- Supabase managed role defaults, migration history, app callsites, service integrations and SECURITY DEFINER ownership/search_path must be included in the next review.

## Required next checks

1. Export exact table/column/sequence ACLs by object and role, including grantor/grant option, PUBLIC, role membership/inheritance and default privileges.
2. Map every direct client operation and every RPC/Edge Function path to required privileges; distinguish service_role server-side usage from browser JWT usage.
3. Enumerate all public functions with identity signature, owner, SECURITY DEFINER, search_path/config, PUBLIC/anon/authenticated/service_role EXECUTE and body-level authorization.
4. Draft exact least-privilege ACL corrections as a separate review-only migration, then test app/RPC behavior and negative privilege paths in disposable PostgreSQL.
5. Obtain explicit approval before any live grant/policy/function changes.

## Status

Grant excess-risk is directly corroborated by the live ACL snapshot; a safe exact revoke set is not yet established. Live pilot readiness remains blocked by migration source/effect reconciliation, real Auth/email invitation validation, reviewed official K53 material and staging acceptance.
