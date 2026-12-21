# K53 Live Reconciliation & Security Gate

Date: 2026-12-21
Source branch: `feature/first-school-first-student-test-20261219`
Working branch: `fix/live-reconciliation-security-20261221`
Scope: review and remediation plan only; no live Supabase changes.

## Gate decision

**Live pilot remains blocked.** Disposable CI is green, but live migration parity, tenant-policy behavior, least-privilege grants, email/Auth acceptance, and cross-school negative tests are not proven.

## Confirmed discrepancies from read-only live catalog audit

- Live schema lacks `public.school_test_learner_assignments`, required by branch migrations for per-learner school test access.
- Live published-content policies allow broader visibility than the candidate branch's school-scoped content and assignment-aware rules.
- Live table grants include privileges such as TRUNCATE, TRIGGER and REFERENCES for anon/authenticated on selected tables; RLS does not replace grant review.
- Live migration ledger contains two live-only versions, including `20261215175029_restrict_platform_owner_bootstrap`, whose original source has not been recovered.
- A same-version policy migration name differs between live and repo; ledger alignment alone cannot establish object parity.

## Follow-up read-only live catalog check (2026-12-21)

A second verbose catalog inspection confirms that the live schema currently has school ownership fields on `schools`, `test_templates`, `questions`, and `test_sessions`, plus the `school_memberships` table and its role/status constraints. It still does not expose `public.school_test_learner_assignments`, which the candidate assignment-aware RPCs and policies reference. The catalog shows three school rows and three membership rows; this is schema/catalog evidence only, not a functional tenant-isolation test. No live SQL was executed beyond catalog inspection.

## Rules for reconciliation

1. Do not blindly replay branch-only migrations against live.
2. Do not mark a migration applied by hand to silence ledger differences.
3. Do not recreate the missing bootstrap migration from assumptions. Recover an authoritative source or define a reviewed desired-state specification with explicit object coverage.
4. Compare tables, columns, constraints, indexes, RLS policies, functions and their ACLs, triggers, table/sequence/function grants, and role memberships.
5. Build a clean disposable PostgreSQL replay and negative acceptance suite before proposing live SQL.
6. Any live DDL, grants, data/Auth configuration, merge, or deployment requires separate explicit approval.

## Required negative/positive acceptance matrix

| Case | Expected |
|---|---|
| Active school + active learner membership + assigned published test | Start and read permitted |
| Suspended/pending/closed school with retained assignment | Learner start and content read denied |
| Inactive learner membership with retained assignment | Learner start and content read denied |
| Unassigned learner calls generic start RPC | Denied; no session or entitlement debit |
| Unassigned learner calls school-specific start RPC | Denied; no session or entitlement debit |
| Manager inserts assignment directly for inactive school | Denied |
| Manager uses assignment RPC for inactive school | Denied |
| Active manager assigns active learner to published school test | Allowed |
| School learner reads another school's content/test | Denied |
| Shared public practice test (school_id NULL) | Existing behavior preserved |
| Owner views own school's learner result | Allowed |
| Instructor views learner outside authorized assignment scope | Denied, per intended role policy |
| Assignment revoked before a new session | New start/read denied |
| Assignment revoked during a session | Product semantics explicitly tested; no implicit policy bypass |
| Concurrent start/submit | No duplicate result or unintended entitlement debit |

## RPC implementation review

The current candidate generic start RPC validates active school, active learner membership, assignment, published content, and entitlement, and stamps `school_id` during session insert. The school-specific start RPC currently calls the generic RPC and then updates session attribution. Before live use, test transactional rollback, concurrency/idempotency, and whether the generic implementation is the single authoritative path. Avoid duplicate entitlement side effects.

## Grant review

Prepare an explicit least-privilege matrix by role (anon, authenticated, service_role, postgres) and object class. Remove unnecessary TRUNCATE, TRIGGER, REFERENCES, and direct writes only after verifying app/RPC needs. Test that SECURITY DEFINER functions have fixed safe search_path, narrow EXECUTE ACLs, and enforce authorization internally.

## Live Auth and email acceptance

Disposable fixture uses synthetic users and service-role invitation acceptance. It does not prove:
- Supabase Auth real invitation/confirmation delivery
- SMTP configuration and real token acceptance
- correct authenticated owner/student onboarding in live environment
- tenant isolation through live PostgREST and Storage
- real K53 content quality/licensing

## Release checklist

- [ ] Recover bootstrap migration or approved desired-state spec
- [ ] Complete object-by-object live/branch diff
- [ ] Produce reviewed reconciliation SQL and rollback notes
- [ ] Run migration replay plus positive and negative acceptance matrix
- [ ] Verify least-privilege grants and SECURITY DEFINER ACLs
- [ ] Test real owner and student signup/invitation/email on a non-production Supabase branch
- [ ] Verify school-to-school isolation and owner/instructor/learner role limits
- [ ] Review actual pilot content and learner workflow
- [ ] Obtain explicit approval for live migration/security changes
- [ ] Apply approved live changes, then re-run acceptance; no deployment until release gate passes

## Current status

- PR #5 full CI: passed on commit `e4825ff8f83c79cdfef61c8244b49e346a8f72b7`.
- Security scan: passed.
- Live reconciliation: not applied.
- Live pilot: blocked pending the checklist above.
