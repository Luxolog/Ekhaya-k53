# K53 Live ACL / SECURITY DEFINER / Default Privilege Audit — 2026-12-23

Repository: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Evidence: read-only queries against PostgreSQL catalogs and information_schema on 2026-12-23.
Safety: no live grants, schema, functions, data, migration ledger, Auth settings or deployment changed.

## New evidence

### 1. Role membership / inheritance

Catalog membership snapshot confirms Supabase's `authenticator` is a member of `anon`, `authenticated`, and `service_role`; `postgres` is a member of these roles and several managed privileged roles with admin option. Supabase managed roles also inherit monitor/read privileges as expected. This means direct ACL rows must be interpreted together with role membership and managed role behavior; do not derive a blanket revoke plan from table_privileges alone.

### 2. Default privileges on future public tables are a material risk

Live `pg_default_acl` contains a public-schema table default ACL owned by `postgres` granting `anon`, `authenticated`, and `service_role` the ACL flags `Dxtm` on newly created tables. PostgreSQL ACL flags include TRUNCATE (`D`), REFERENCES (`x`), and TRIGGER (`t`); the catalog also shows `m` in this managed ACL string, which requires decoding/verification against the exact Supabase/Postgres version before interpreting it. These default privileges are a separate exposure from the currently existing table grants and may silently apply to future public tables. Confirm intended managed defaults and migration-created object behavior before any change.

### 3. Existing public-table grant snapshot corroborates excess table privileges

The exact `information_schema.table_privileges` rows list anon with REFERENCES/TRIGGER/TRUNCATE on many current K53 public tables, including schools, school_memberships, profiles, platform_user_roles, test_templates and question/content tables. Authenticated has app-required DML/SELECT in selected tables plus REFERENCES/TRIGGER/TRUNCATE. Service_role shows the same non-DML flags broadly. Grantor is reported as postgres, with no grant option on the inspected rows.

This is a concrete least-privilege review finding, but role membership, RLS, managed Supabase role semantics, table owners, defaults and callsites must be reconciled before exact corrective SQL is proposed.

### 4. Exact public SECURITY DEFINER inventory and execution ACLs

Catalog query returned 17 public SECURITY DEFINER functions. Inspected function owners are `postgres`; all listed functions have an explicit `search_path` setting (most set empty, event trigger sets pg_catalog). The ACL strings show `authenticated=X/postgres` for 13 K53 admin/learner RPCs and owner EXECUTE; no PUBLIC/anon EXECUTE appears in the listed ACLs. Two trigger handlers and the RLS event trigger show owner-only EXECUTE.

The 13 authenticated-executable functions include platform-admin content authoring/publish/import/review, answer-key read, school-status change, and learner session/review/submit. Body inspection shows platform-admin checks on admin RPCs; learner RPCs check `auth.uid()` and session ownership. The answer-key RPC explicitly calls `private.is_platform_admin()`. Authenticated EXECUTE plus body checks is not automatically a bypass, but exact tests for each unauthorized call remain required.

### 5. Live learner start RPC remains behind branch parity

The live `k53_start_test_session(uuid)` body reviewed in the catalog currently checks authentication, published test/content, approved questions and entitlement, but does not contain the branch's newer school-active, active-membership, assignment and school-stamping conditions. The branch candidate was updated to enforce these checks; live parity remains a blocker until a verified reconciliation is approved and applied in a controlled environment.

## Safe next steps

1. Confirm with Supabase managed-role/default-ACL documentation or a provider-supported baseline what the public `postgres` default ACL `Dxtm` means and whether it is intentional.
2. Export exact ACLs by object, role, grantor, grant option, PUBLIC, role membership and default ACL; separately include schemas, sequences, columns and RLS.
3. Map browser, Edge Function and server/service_role callsites to required privileges and function calls.
4. Draft a precise least-privilege correction and forward-only live reconciliation as review-only SQL; test on disposable PostgreSQL with positive and negative role tests.
5. Recover authoritative SQL/effects for the two live-only migration ledger versions and compare the live 20261215175005 effects with branch policy-hardening source. Do not infer source from names.
6. Validate real Auth signup/verification and school invitation delivery/acceptance in non-production, then run a school owner/student pilot acceptance checklist.

## Readiness

CI is green on branch commit `1f17fab7986d347e5a7cb4714cc69710b36fe6de`, including build/unit, Edge Function typecheck, browser tests and disposable PostgreSQL/PostgREST learner journey. This live audit is read-only and confirms a real default-ACL/grant review issue and live RPC/schema parity gaps. Real Auth/email, trusted migration-source recovery, official K53 content review and staging school acceptance remain unverified.

**No live changes, merge or production deployment were performed. Explicit user approval remains required.**
