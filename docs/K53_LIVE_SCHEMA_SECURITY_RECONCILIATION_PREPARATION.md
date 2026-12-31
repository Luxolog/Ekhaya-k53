# Ekhaya K53 — Live Schema/Security Reconciliation Preparation

**Repository:** `Luxolog/Ekhaya-k53`  
**Target branch:** `feature/first-school-first-student-test-20261219`  
**Supabase project:** `uokpkonbobxsmhfkdxug`  
**Prepared:** 2026-12-20  
**State:** Preparation only — no live changes authorized or performed

## Gate summary

The first-school / first-student journey is implemented in the repository and passed disposable PostgreSQL acceptance in CI run 602 (commit `6589c62ae7fbcf3da97572fb03929414fe163b9b`). It is not yet a live pilot: CI uses synthetic Auth/Storage stubs, synthetic test content, and excludes an unrecovered live-only migration.

Live read-only catalog review found material drift from the branch security baseline. Do not replay the repository migration folder wholesale or apply a table-only patch.

## Reconciliation inventory

| Area | Live read-only finding | Intended branch baseline | Required preparation |
|---|---|---|---|
| Learner test assignment | `public.school_test_learner_assignments` absent in live catalog | Table, tenant FK constraints, RLS, manager insert/delete, learner/manager SELECT | Verify dependent school/template/membership objects and constraints; create/review isolated forward migration |
| Published school content | Live policies allow published content/templates broadly; individual-assignment predicates missing | School content managers and assigned learners only; shared approved content remains public to authenticated learners as scoped | Compare every content/question/template/options/media policy and its related joins |
| Membership roles | Live update policy lacks explicit self-role and owner-role guard | Prevent self-promotion and school-owner role changes; enforce allowed target role list | Reconcile column grants and both USING/WITH CHECK predicates |
| Instructor results | Live session/submission visibility is school-wide for instructors | Restrict instructor visibility to explicitly assigned learners; owner/admin/platform admin retain permitted oversight | Validate restrictive session SELECT guard and result/answer policy interactions |
| Table privileges | Read-only grants audit surfaced broad anon/authenticated TRUNCATE, TRIGGER, REFERENCES and DML grants | Least privilege plus RLS; API roles receive only operations needed by app/RPCs | Per-table role/operation matrix, API/PostgREST behavior review, exact revokes/grants and regression checks |
| Bootstrap migration | Live ledger contains `20261215175029_restrict_platform_owner_bootstrap`; source was not recovered from repo/history | Unknown until authoritative source or verified specification found | Stop: do not invent or substitute migration semantics |
| Migration ledger | 45 branch files vs 17 live ledger records; 31 branch-only, 2 live-only, 1 same-version naming mismatch | Ledger and actual object state reconciled with evidence | Build ordered effect-by-effect diff; never manually mark versions applied |

## Safe work sequence

1. Recover the original bootstrap migration from trusted artifact/backup/release history, or obtain an approved and independently verified desired-state specification. Until then, the bootstrap security gate remains BLOCKED.
2. For each branch-only migration, inventory exact tables, columns, constraints, indexes, functions, triggers, policies, table/sequence/function ACLs, and dependencies. Classify each effect as already present, missing, divergent, or unknown.
3. Build a migration bundle in a separate reconciliation branch. Separate schema/assignment work, policy/function hardening, and least-privilege grant changes into reviewable units. Preserve data; avoid blanket grant revocation before enumerating required client and service operations.
4. Add/extend disposable PostgreSQL contracts for table shape, RLS, assignment lifecycle, tenant isolation, learner self-access, instructor assigned-learner scope, manager role boundaries, RPC execute ACLs, and anon/authenticated privilege checks.
5. Replay the bundle from a clean disposable database, then run the complete app, browser, Edge Function, and first-school/student acceptance suite. Capture commit-specific CI evidence.
6. Conduct a final live read-only preflight and prepare exact execution/rollback steps. Live application, Auth/email configuration, merge, and deployment each remain separate approval gates.
7. After explicit live approval and migration application, perform real school owner login, invitation/email acceptance, student login, assignment, session, server score/result, and cross-school isolation tests using approved content and test identities.

## Current acceptance and limitations

- **Branch first-school/student acceptance:** previously PASS in disposable CI run 602.
- **Live owner/student login and invitation delivery:** not yet tested.
- **Live individual test assignment:** blocked by missing assignment table and policy drift.
- **Live security parity:** not established; bootstrap source and complete migration effect comparison remain open.
- **Official reviewed K53 question bank:** not yet proven by synthetic CI fixtures.
- **Live database, migration ledger, Auth settings, content, merge, and deployment:** untouched; explicit approval required before changes.

## CI regression discovered during preparation

CI run 616 for commit `9ed3103b20656f61572fd3d952cded49ec2a4c76` failed in the new security-contract test, not in migration replay or the learner journey. The assertion looked for the owner-role restriction only in the membership policy's WITH CHECK expression, while the migration intentionally places the existing-owner restriction in USING and the allowed-role list in WITH CHECK. The contract was corrected to inspect both predicates in commit `3c57384287a79fefa3c2ddc3a0600d76382c4984`. The rerun is pending; do not mark this contract verified until CI passes.

## Safety boundary

This document and its associated test-only correction are development-branch preparation. No live SQL/DDL, data, migration history, Auth settings, Edge Function configuration, merge, or deployment was changed.
