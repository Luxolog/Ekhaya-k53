# K53 Pilot Readiness — Live Policy and Entry-Point Review (2026-12-23)

Repository: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Scope: read-only inspection of live policies, SECURITY DEFINER entry points, schema and grants. No production DDL, data, Auth, Edge Function or deployment changes.

## Verified migration ledger

Live migration history returned 17 rows. The two live-only versions remain:
- `20261215175029 restrict_platform_owner_bootstrap`
- `20261219183232 k53_school_scoped_content_and_school_status_rpc`

Version `20261215175005` is named `k53_rls_policy_lint_cleanup` live, while branch source uses `k53_policy_hardening`. Source/effects for the two live-only entries and object-level parity for the name mismatch have not been recovered. No migration is safe to compose by guessing these effects.

## Concrete live access-control findings

### Published-content policies are permissive

Catalog inspection confirms SELECT policies on `test_templates`, `content_versions`, `questions`, `question_options`, and `question_media` that grant authenticated users access to published content. PostgreSQL permissive policies combine with OR, so adding a separate assignment-aware permissive policy alone cannot restrict these older paths. A restrictive policy or a carefully verified replacement of all relevant permissive policies is required to close the bypass.

The candidate branch policy migration adds restrictive guards for these related content tables. It is candidate code only; it has not been deployed. It needs disposable PostgreSQL tests for:
- assigned learner can read assigned published school test and its question/options/media;
- unassigned learner in the same school cannot read it;
- learner from another school cannot read it;
- school manager can access/manage own school content but not another school;
- public/global published practice content remains accessible under intended rules;
- inactive/suspended school and inactive/removed membership lose access.

### Generic session start is a direct bypass candidate

The live SECURITY DEFINER `public.k53_start_test_session(uuid)` checks authentication, published template/content, approved questions, and learner entitlement. The inspected live body does **not** enforce school lifecycle, active learner membership, or individual assignment, and inserts sessions without copying `test_templates.school_id` into `test_sessions.school_id`.

The candidate branch replaces this generic RPC with school checks and assignment validation and adds a school-specific wrapper. This is a high-priority security gate, but the replacement must be validated against all callers and result/reporting behavior before any live change.

### School membership lifecycle and management

Live policy/function inspection:
- school creation requires `owner_user_id=auth.uid()` and pending status; a trigger creates the owner membership.
- school membership INSERT policy permits a school manager to add school_admin, instructor, or learner in invited/active states.
- membership SELECT allows the member, manager, platform admin, and instructor.
- membership UPDATE is manager/platform-admin scoped.
- school UPDATE is manager/platform-admin scoped.
- `private.can_manage_school` recognizes owner or active school_owner/school_admin helper membership.
- `private.has_school_role` checks active membership.
- `k53_admin_set_school_status` is SECURITY DEFINER and explicitly checks authenticated platform-admin role, validates status values, updates the school, and records an audit event.

Still to validate: actual invitation token/acceptance workflow, pending/invited membership activation, owner/admin/instructor capability boundaries, and status changes' impact on existing sessions/results.

## Privilege review

The earlier read-only catalog scan found anon table privileges including TRUNCATE, TRIGGER and REFERENCES. A full table-by-table matrix is still required before any revocation. Do not blindly revoke or assume these grants are unused.

Security advisor currently flags leaked-password protection disabled and authenticated-executable SECURITY DEFINER admin RPCs. Inspected admin functions have explicit platform-admin checks, but each function still needs a caller/execute-grant review and regression test; answer-key access must remain platform-admin-only.

## CI snapshot at review time

Latest commit: `150e75ddd486543b4c4836bd112a19a8f920a7b2`
PR #5: open and unmerged.
Run #1027:
- PostgreSQL migration replay/contracts: passed.
- Edge Function typecheck: passed.
- Learner browser E2E: passed.
- Build/unit tests: passed.
- Public practice test E2E: passed.
- Disposable PostgREST-backed learner journey: in progress at the time checked.

This CI is branch/disposable evidence, not live schema parity, real Auth/email delivery, or pilot certification.

## Remaining safe gates

1. Recover authoritative SQL/history for the two live-only migration versions and verify the version-name mismatch effects.
2. Run full cross-school positive/negative RLS and direct-RPC bypass tests against disposable PostgreSQL using candidate assignment migrations.
3. Review complete grants and execute privileges per role/function; retain only privileges required by app behavior.
4. Validate invitation acceptance and role/status lifecycle with real Auth test accounts in an approved non-production environment.
5. Use sourced official K53 question/answer material and review citations/answer keys; current synthetic fixture content is not school curriculum.
6. Conduct pilot smoke test and rollback plan in staging.
7. Any live migration, data/Auth/function change, merge, or production deployment remains gated on explicit user approval.

**Status:** branch implementation is advancing and tests are passing, but live pilot readiness is not established.