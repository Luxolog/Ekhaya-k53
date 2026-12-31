# K53 Live Supabase Read-Only Reconciliation — 2026-12-23

Project: `uokpkonbobxsmhfkdxug` (Ekhaya K53 platform)
Branch: `feature/first-school-first-student-test-20261219`
Scope: read-only catalog, migration ledger, policy, privilege and function inspection. No live DDL/data/auth/function deployment performed.

## Live migration ledger

Connector reports 17 applied entries:
- 15 corresponding branch versions from `20261215174942` through `20261215184240`
- live-only `20261215175029 restrict_platform_owner_bootstrap`
- live-only `20261219183232 k53_school_scoped_content_and_school_status_rpc`
- `20261215175005` is recorded live as `k53_rls_policy_lint_cleanup`, branch source is `k53_policy_hardening`

Do not infer or fabricate SQL effects from names. Historical source recovery and effect comparison remain necessary.

## Confirmed live structure and gaps

- `schools`, `school_memberships`, `test_templates.school_id`, `questions.school_id`, and `test_sessions.school_id` exist.
- Live schema catalog does not show `school_test_learner_assignments` or `school_test_templates`.
- The branch assignment migration targets `test_templates.school_id` and adds the individual assignment table and manager/learner RPCs. It remains candidate SQL only.
- Live SELECT policies on published `test_templates`, `content_versions`, `questions`, `question_options`, and `question_media` remain permissive published-content rules; no individual test assignment gate is currently present in those inspected policy definitions.
- `private.can_manage_school(uuid)` currently allows the school owner or active school_owner/school_admin helper role; `private.is_platform_admin()` checks platform_user_roles.
- `k53_admin_set_school_status(uuid,text)` is SECURITY DEFINER, checks authenticated platform-admin role, validates the status set, writes status and audit event.
- Live grant catalog shows anon has TRUNCATE, TRIGGER and REFERENCES on public tables (confirmed on a sample covering categories, content, platform roles, profiles, media, options, questions, school/member, test template tables). These should be reviewed as a least-privilege grant matrix; do not blanket revoke without verifying app and migration requirements.

## Security advisor snapshot

Read-only Supabase security advisor returned:
- Leaked password protection disabled (warning).
- 13 authenticated-executable SECURITY DEFINER public K53 admin RPC warnings, including question/template creation, duplicate search, answer-key retrieval, publish/review/status/update RPCs.

The inspected admin RPC bodies perform explicit `auth.uid()` and `private.is_platform_admin()` checks. The advisor finding is about exposure/callability and requires role/function-specific risk review, not blind revocation. In particular, admin answer-key retrieval must stay restricted to platform admins and never become learner-facing.

## Next safe actions

1. Recover authoritative source/effects for both live-only migration versions from trusted deployment/archive/SQL history; do not guess.
2. Compare live version 20261215175005 effects to branch policy-hardening source and record object-level parity.
3. Build a complete grant matrix for anon/authenticated/service_role, table by table, retaining app-required privileges and removing only reviewed unnecessary privileges in a future migration.
4. Inspect exact existing school membership/invitation functions, school status lifecycle, session RPC and content policies against candidate assignment migrations.
5. Compose a forward-only reconciliation patch from verified live state, then replay in disposable PostgreSQL and run cross-school positive/negative tests.
6. Production changes remain gated by explicit user approval.

## Readiness

Latest branch CI run #1023 passed disposable PostgREST-to-PostgreSQL learner flow and existing suites. This read-only audit identifies concrete live schema/security drift but does not establish live pilot readiness. Real Auth/email invitation, official sourced K53 content, and pilot smoke tests remain outstanding.
