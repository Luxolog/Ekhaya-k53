# K53 Forward Migration Execution Plan — 2026-12-23

**Status: REVIEW/PREPARATION ONLY — NOT APPLY-READY**
Repo: `Luxolog/Ekhaya-k53` | Branch: `feature/first-school-first-student-test-20261219` | PR #5 open/unmerged
Live project: `uokpkonbobxsmhfkdxug`

## Preconditions / unresolved inputs

1. Original source/effects for live-only `20261215175029 restrict_platform_owner_bootstrap` remain unrecovered.
2. Candidate source for live-only `20261219183232 k53_school_scoped_content_and_school_status_rpc` exists under a different version; exact effect parity is unverified.
3. Live version `20261215175005` vs branch `k53_policy_hardening` effects remain unverified.
4. Need a complete branch migration effect/dependency inventory and current live policies/functions/grants.
5. Current CI is green on branch but disposable test schema is not a faithful proven production baseline.

## Proposed safe sequence (future reviewed bundle)

- R0 Freeze read-only evidence: migration ledger, schemas, constraints, indexes, triggers, policies, function definitions/owners/configuration/ACLs, table/column/sequence grants and dependencies.
- R1 Recover trusted migration artifacts or formally replace missing history with a provenance-backed desired-state spec; clearly distinguish historical source from new corrective SQL.
- R2 Produce object-by-object live-to-branch diff and review every branch-only migration effect; do not assume absent ledger entry means absent object.
- R3 Run data preflight: malformed/orphaned markers, canonical/marker disagreement, central-vs-school links, template/version mismatch, question/version mismatch including NULL, assignment/template/member mismatch, inactive/suspended school/member records.
- R4 Design forward-only SQL based on verified live state; avoid blind replay and fake ledger repair. Use transactional boundaries, constraints, idempotence safeguards and fail-closed checks where appropriate. Include explicit data preservation and rollback limits.
- R5 Replay in disposable PostgreSQL using faithful baseline and recovered live-only effects. Run migration replay, application contracts, owner/admin/instructor/learner tests, assigned/unassigned/cross-school content and test-start denial, lifecycle suspension, server scoring and result visibility.
- R6 Final read-only live preflight; produce exact proposed object changes and recovery steps.
- R7 Obtain explicit user approval before any live migration, merge, deployment, grant/policy change, or pilot activation.

## Rollback/recovery

- Prefer transaction rollback for migration-time failures where supported.
- For post-commit data changes, specify backup/restore or corrective forward migration; do not promise automatic rollback of irreversible data operations.
- Keep live migration ledger untouched until an approved execution plan specifies how Supabase migration tracking will be handled.
- Capture pre-change object definitions and data-integrity counts; verify post-change catalog and key workflows.
- Define owner/operator and stop conditions before apply.

## Current exit result

- CI on target HEAD: PASS (K53 CI push #1059, PR #1060; security #904).
- Migration history: PARTIAL recovery; bootstrap source unresolved.
- Schema reconciliation: confirmed core gaps, object-level parity still incomplete.
- Forward migration bundle: NOT CREATED/APPLY-READY; blocked on source/effect recovery and full baseline validation.
- Live Supabase modified: NO.
- Production deployed / PR merged: NO.
