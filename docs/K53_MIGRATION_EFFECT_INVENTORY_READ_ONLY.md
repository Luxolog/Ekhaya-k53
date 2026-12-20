# Ekhaya K53 — Migration Effect Inventory (Read-only Live Comparison)

**Prepared:** 2026-12-20  
**Branch:** `feature/first-school-first-student-test-20261219`  
**Purpose:** Document known migration effects and live catalog differences before any production reconciliation.  
**Safety:** This is documentation only. No live SQL/DDL, data, Auth, migration ledger, merge, or deployment changes.

## Validation baseline

Latest branch commit `b73bb2a035d96c867c99000d640bd26e1af99aa9` has full K53 CI run #627 green:
- PostgreSQL migration replay + database contracts + first-school/student acceptance
- Browser learner journey
- Public practice test browser E2E
- Edge Function type-check
- Unit tests and application build

This validates repository behavior against disposable PostgreSQL fixtures. It does not establish live Supabase parity, real email delivery, or approved production question content.

## Effect-by-effect findings

| Migration / object | Intended effect | Live evidence already collected | Status / safe next action |
|---|---|---|---|
| `20261219190000_k53_school_individual_test_assignments.sql` | Create learner-specific test assignment table, uniqueness and learner index; RLS for learner/manager select and manager insert/delete; authenticated grants; assignment and start-session SECURITY DEFINER RPCs with empty search_path and explicit auth/school/learner/published-test checks | Live catalog audit confirmed `public.school_test_learner_assignments` is absent; existing schools, memberships and school test template objects are present | **Missing / blocked.** Verify all FK targets, unique/index definitions, function dependencies, ACLs and RLS helper semantics before preparing an isolated forward migration |
| `20261219191000_k53_school_content_individual_assignment_rls.sql` | Replace SELECT policies on content versions, questions, templates, options and media so school-scoped content is manager-only or available to learners through individual assignment; preserve shared published content | Live policy audit found published content/version/template/question/options/media access predicates lack learner assignment gating and some school-scoped content restrictions | **Policy drift / high impact.** Prepare a policy-by-policy change set and test both intended access and denial paths; ensure linked question/options/media visibility cannot bypass assignment scope |
| `20261215175005_k53_policy_hardening.sql` | Split admin write policies by operation and revoke execute on `public.rls_auto_enable()` from public/anon/authenticated | Live ledger has same-version name mismatch: branch policy-hardening name vs live `20261215175005_k53_rls_policy_lint_cleanup`; earlier audit indicates policy drift but does not establish every effect of this file | **Unknown/partial.** Compare current policies and function ACL against exact SQL before deciding whether effects are present or divergent |
| Membership role/update hardening | Prevent self-role escalation and owner-role changes; constrain manager role edits | Live `school_memberships_update_manager` policy was observed without the branch's explicit self-role and owner protections | **Drift.** Confirm full policy expression and all direct column/table grants; test owner, instructor, learner, self-edit and cross-school negative cases |
| Instructor result/session scoping | Limit instructor access to explicitly assigned learners while retaining allowed owner/admin oversight | Live session/submission SELECT policies observed as school-wide for instructors; branch adds restrictive assigned-learner guard | **Drift.** Inspect every permissive and restrictive policy together, including joins/functions and answer/result tables; test multiple instructors and unassigned learners |
| Table privileges | Restrict API roles to operations required by the app and RPCs | Live grants audit found broad anon/authenticated privileges including TRUNCATE, TRIGGER, REFERENCES and some direct DML/SELECT | **Security review required.** Build per-table role/operation matrix first. Do not blanket-revoke; preserve legitimate PostgREST/client flows and validate service-role behavior |
| `20261215175029_restrict_platform_owner_bootstrap` | Live-only bootstrap protection (exact intended behavior unknown) | Source file/commit was not recovered from connected repository/history; current catalog evidence does not prove original semantics | **Hard blocker.** Recover authoritative migration artifact or approve a verified desired-state specification. Do not invent replacement SQL |
| `20261219183232_k53_school_scoped_content_and_school_status_rpc` | Live-only migration; exact repository counterpart/effect needs reconciliation | Present in live migration ledger; repo branch does not contain same version | **Needs effect diff.** Recover source or inspect exact live objects/functions/policies and document equivalence before any ledger decision |
| Migration ledger overall | Reconcile recorded history with actual schema effects | Branch has 45 migration files; live ledger has 17 entries; 31 branch-only, 2 live-only, 1 same-version name discrepancy | **Not safe to replay wholesale.** Build dependency-ordered object/effect map; never manually mark migrations applied based only on object existence |

## Mandatory acceptance tests for a future disposable reconciliation bundle

1. Clean migration replay with all required objects, indexes, FK constraints and RPC signatures.
2. Owner can assign a published school test to an active learner in that same school.
3. Assignment rejects non-member, inactive learner, unpublished/unlinked test, wrong school, and non-manager caller.
4. Assigned learner can access only their assigned school test and its related questions/options/media; unassigned learner cannot.
5. Shared approved published content remains accessible according to the intended shared-content rules.
6. Instructor can view only explicitly assigned learners' sessions/submissions; school owner/admin retains intended oversight.
7. School owner/instructor cannot self-promote, alter owner role, or modify another school's membership.
8. Anon/authenticated privileges are least-privilege; no unintended TRUNCATE/TRIGGER/REFERENCES or direct DML; required app/RPC actions still work.
9. SECURITY DEFINER RPCs use safe search_path, explicit authorization and narrowly scoped EXECUTE grants.
10. Full browser, Edge Function, unit/build, and first-school/student acceptance suites pass.

## Release gates still separate

- Authoritative bootstrap migration recovery or verified specification
- Complete effect-level comparison and reviewed reconciliation bundle
- Disposable PostgreSQL acceptance for both allowed and denied access paths
- Final live read-only preflight
- **Separate explicit approval** before live migration/grant changes
- Real owner login, student invitation/email delivery, assigned test, scoring/result and cross-school isolation validation
- Separate explicit approval for merge/deployment

**Current state:** Branch CI green; live pilot remains blocked.