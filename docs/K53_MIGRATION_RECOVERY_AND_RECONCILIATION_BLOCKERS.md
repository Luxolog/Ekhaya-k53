# K53 Migration Recovery & Reconciliation Blockers

**Repository:** Luxolog/Ekhaya-k53  
**Branch:** feature/first-school-first-student-test-20261219  
**Prepared:** 2026-12-20  
**Purpose:** Capture migration recovery evidence and define a safe, auditable next step for reconciling the pilot branch with the connected live Supabase baseline.  
**Safety boundary:** Read-only live inspection and repository documentation only. No live DDL/DML, migration ledger edits, Auth/configuration changes, merge, or deployment.

## Status

**M0 production reconciliation remains BLOCKED.** The first-school → student invitation → assigned test → server-scored result journey passes the disposable PostgreSQL acceptance workflow on this branch, but the disposable harness explicitly omits unrecovered live-only migration effects and uses test Auth/email stubs. It does not establish live schema parity or production readiness.

## Migration ledger evidence

The latest documented read-only comparison records:

- 45 migration files in the branch; 17 entries in the connected live migration ledger.
- 31 branch-only migration files. Ledger absence alone does not prove their effects are absent; object-level comparison is required.
- Two live-only migration versions whose source/effects are not recovered from the connected repository:
  - `20261215175029_restrict_platform_owner_bootstrap`
  - `20261219183232_k53_school_scoped_content_and_school_status_rpc`
- Same-version naming discrepancy:
  - Live ledger: `20261215175005_k53_rls_policy_lint_cleanup`
  - Branch file: `20261215175005_k53_policy_hardening`

## Bootstrap source recovery

Repository file and commit-history searches for `20261215175029_restrict_platform_owner_bootstrap` and related bootstrap references did not recover an authoritative SQL source or matching commit. The live catalog shows current platform-admin helper/RPC behavior, but catalog state is not proof of the original migration's full intent, object list, or protections.

**Do not recreate this migration by guessing.** Recovery requires one of:
1. Original migration SQL from a trusted developer backup or source-control artifact.
2. A trusted release/archive artifact containing the exact migration.
3. A verified desired-state specification, reviewed by the system owner, that explicitly replaces the missing historical source and lists every required security effect.

## Confirmed live catalog concerns (read-only observations)

Previously captured catalog evidence indicates:

- `public.school_test_learner_assignments` is absent from live schema, while branch learner-assignment migrations depend on it.
- Live published-content/template/question policies do not reflect the branch's proposed learner assignment restrictions in the inspected predicates.
- Live school membership update policy lacks the branch's explicit self-role-change and owner-role safeguards.
- Live session/submission reads allow school-wide owner/admin/instructor visibility; branch candidate policy aims to constrain instructors to assigned learners.
- Authenticated/anon table grants include broad privileges such as TRUNCATE, TRIGGER, REFERENCES and some direct write/read grants. RLS policy review must be paired with an explicit table/operation privilege matrix.
- The live generic test-start RPC does not enforce learner assignment for school tests in its captured body; the branch adds an assignment gate.

These are catalog snapshots and policy/function observations, not a complete exhaustive security audit.

## Required recovery inputs

Before drafting a live reconciliation migration, collect and verify:

- Original bootstrap migration SQL or approved replacement desired-state specification.
- Trusted source/effects for the live-only school-scoped content/status RPC migration.
- Exact intended effects of the same-version policy cleanup migration.
- Current live schema snapshot: tables, columns, constraints, indexes, sequences, functions, triggers, RLS policies, policy permissiveness, table grants and function ACLs.
- Branch migration dependency graph and object-level effect inventory.
- Existing production data/lifecycle rules for school membership, assignment revocation, active sessions, learner results, and historic records.

## Safe execution plan

1. Recover or formally replace the missing migration specifications; document provenance and review.
2. Produce an object-by-object diff for every branch-only migration against live state. Do not infer effects solely from ledger entries.
3. Design a forward-only reconciliation bundle based on verified live baseline. Avoid blindly replaying branch migrations or manually marking ledger versions applied.
4. Review table privileges and function execution grants separately from RLS; use least privilege and preserve required service/admin operations.
5. Replay the complete bundle in disposable PostgreSQL from a faithful baseline, including recovered live-only effects.
6. Run positive and negative tests for cross-school access, owner/instructor/learner role boundaries, assignment lifecycle, content versions/questions/options/media, generic and school-specific start RPCs, session attribution, submission scoring, and persisted results.
7. Conduct a final read-only live preflight and prepare rollback/monitoring steps.
8. Request explicit approval before any live migration or security privilege change. Production migration, merge, deployment, and pilot activation remain separate approval gates.
9. After approved live reconciliation, test real Auth/invitation/email delivery and the complete pilot workflow against live services.

## Exit criteria

M0 may move from BLOCKED only when:

- Missing migration sources/effects are authoritative or formally replaced by reviewed desired-state specifications.
- Live-to-branch object-level reconciliation is complete.
- The proposed bundle replays cleanly in disposable PostgreSQL from a faithful live baseline.
- Required positive and negative security acceptance tests pass.
- A reviewed production change plan and rollback strategy exist.
- The system owner explicitly approves the live change.

## Evidence / related documents

- `docs/K53_MIGRATION_EFFECT_INVENTORY_READ_ONLY.md`
- `docs/K53_LIVE_SCHEMA_SECURITY_RECONCILIATION_PREPARATION.md`
- `docs/K53_PRODUCTION_RECONCILIATION_EXECUTION_PLAN.md`
- `docs/K53_CANDIDATE_ASSIGNMENT_RLS_MIGRATION_REVIEW.md`
- `docs/PILOT_RELEASE_CONFIGURATION_CHECKLIST.md`
- PR #5: https://github.com/Luxolog/Ekhaya-k53/pull/5

**No live Supabase change, migration execution, merge, or deployment was performed while preparing this report.**
