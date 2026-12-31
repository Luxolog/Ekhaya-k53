# K53 Outstanding Pilot Gates — Verified Branch Progress (2026-12-23)

Repo: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
PR: #5 — https://github.com/Luxolog/Ekhaya-k53/pull/5
Review commit: `6817420b5bcfb33f667010aeeffdb6259864b4c5`
Live project: `uokpkonbobxsmhfkdxug`
Scope: branch CI and read-only live inspection only. No live mutation, merge, or deployment.

## Latest CI result

Workflow run #1029 on commit `6817420b5bcfb33f667010aeeffdb6259864b4c5` completed all jobs successfully:
- Build + unit tests
- Edge Function typecheck
- Learner browser E2E
- Public practice browser E2E
- PostgreSQL migration replay/contracts
- Disposable browser → PostgREST → PostgreSQL school/learner journey, including one persisted server-scored result and one entitlement debit

Security scan run #889 for the same commit also passed.

This is reproducible branch/disposable CI evidence only; it is not live Supabase schema parity, real Auth/email acceptance, official curriculum verification, or pilot certification.

## Current assignment/session branch review

The current assignment migration replaces the generic `k53_start_test_session(uuid)` with checks for:
- authenticated user;
- published template and content;
- active school when the template is school-owned;
- active learner membership in that school;
- individual learner assignment;
- existing entitlement quota and scoring/session prerequisites;
- school ID stamped onto the created test session.

The school-specific start RPC validates school/member/assignment and delegates to the generic RPC. The earlier review statement that the current candidate generic RPC omitted active-school and active-membership checks is stale; source on this branch now contains those checks. Lifecycle regression tests also assert suspended school and removed learner membership block both content reads and generic session start.

Candidate RLS migration includes restrictive SELECT guards because legacy permissive policies combine with OR. Existing disposable contracts cover cross-school learner isolation, unassigned learner denial, own-school manager access, and lifecycle suspension/deactivation.

## Remaining blockers (no guessing)

### 1. Live migration source/effects
Live ledger remains 17 versions versus 45 branch migration files. Two live-only versions are unresolved:
- `20261215175029 restrict_platform_owner_bootstrap`
- `20261219183232 k53_school_scoped_content_and_school_status_rpc`

For the bootstrap version, live catalog effects partly corroborate a no-self-promotion posture, but this is not original source recovery. A prior PR patch contains candidate source for school-scoping/status behavior under a different filename/version; it still needs full object-effect/dependency comparison. Do not fake migration ledger repair or apply guessed source.

### 2. Least-privilege grant matrix
Read-only inspection confirms authenticated EXECUTE and no anon EXECUTE on inspected public K53 SECURITY DEFINER RPCs, including the platform-admin answer-key RPC. Each inspected admin function must still be reviewed for authorization body and call need. Broad table-level anon/authenticated grants including TRUNCATE/TRIGGER/REFERENCES require a full table-operation matrix before exact revokes/grants can safely be proposed. No blanket revoke applied.

### 3. Real non-production Auth/email and invitations
Disposable acceptance uses synthetic confirmed Auth users and service-role test harness calls. It does not prove actual sign-up/verification, email deliverability, invitation delivery/acceptance through deployed Edge Function, session/device registration with real JWTs, or owner/student login in a real staging environment.

### 4. Official K53 material
CI fixture questions and answer keys are synthetic. They cannot be used as school curriculum. Need reviewed, sourced official/reliable content and answer-key validation before learners use production-like assessments.

### 5. Pilot staging acceptance
Still requires a dedicated non-production school owner, instructor/admin if needed, learner accounts, verified invitation route, school branding/settings, assignment, timed session, server scoring/result reporting, cross-school denial checks, and a rollback/support procedure. Keep staging/production boundaries explicit.

## Next safe sequence

1. Recover the two live-only migration sources or obtain a verified desired-state/object-effect specification; complete exact live-versus-branch catalog reconciliation.
2. Build a per-table role/operation grant matrix and per-function EXECUTE/authentication/authorization matrix; prepare proposed least-privilege changes as review-only SQL.
3. Finish non-production real Auth + email/invitation smoke test without touching live user data or production settings.
4. Import/review official sourced K53 content and answer keys.
5. Run the pilot acceptance checklist on staging and report pass/fail evidence.
6. Keep merge and live migrations/deployment behind explicit `APPROVE`.

**Readiness:** branch journey and disposable CI are green. Live pilot readiness remains blocked by migration reconciliation, real Auth/email, official content, and staging smoke test.