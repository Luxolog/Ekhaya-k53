# K53 Live-to-Branch Reconciliation — Safety Review (Draft)

Date: 2026-12-21
Repository: Luxolog/Ekhaya-k53
Branch: feature/first-school-first-student-test-20261219
Purpose: capture read-only live schema/policy/grant findings and review candidate migrations before any live change.

## Safety status
- Live Supabase inspection was read-only.
- No live migration, data, school status, Auth, or deployment changes were made.
- This is a review worksheet, not an apply-ready bundle. Apply is blocked until missing live-only migration source/effects are recovered, exact migration ledger differences are reconciled, and full disposable PostgreSQL replay plus security tests pass.

## Confirmed live findings
1. Live ledger previously observed at 17 migrations; branch contains 45 migration files.
2. `public.school_test_learner_assignments` is absent from live.
3. Live `public.k53_start_test_session(uuid)` does not enforce individual school test assignment; branch migration `20261219190000_k53_school_individual_test_assignments.sql` replaces it and checks assignment.
4. Live SELECT policies on `content_versions`, `questions`, `test_templates`, `test_template_questions`, `question_options`, and `question_media` allow broad published visibility. Branch migration `20261219191000_k53_school_content_individual_assignment_rls.sql` narrows school-specific content using learner assignment checks.
5. Live membership/session/result policies need review against branch intended school-scoped roles.
6. Read-only grant audit showed unnecessary privileges such as TRIGGER, TRUNCATE, REFERENCES granted to anon/authenticated on public school/content tables. Do not revoke blindly: build table-by-table minimum grant matrix after tracing RPC and app paths.

## Critical missing-source blockers
Live-only migration source/effects are not present at expected branch paths:
- `20261215175029_restrict_platform_owner_bootstrap`
- `20261219183232_k53_school_scoped_content_and_school_status_rpc`

Ledger naming mismatch:
- Live: `20261215175005_k53_rls_policy_lint_cleanup`
- Branch: `20261215175005_k53_policy_hardening`

Do not invent or mark these migrations applied. Recover exact SQL from source control/history/backup and compare actual catalog effects.

## Required reconciliation bundle
A. Recover source for missing live-only migrations and map exact live catalog objects they created/changed.
B. Reconcile migration ledger by exact version/name, not count. Produce source-to-ledger map and identify branch-only migrations that may be needed.
C. Build disposable DB from canonical branch migrations and verify clean replay.
D. Build separate disposable clone/replay using recovered live effects plus candidate reconciliation; compare schemas, constraints, indexes, triggers, functions, grants, policies, extensions, and migration ledger.
E. Add negative tests for cross-school reads, assignment bypass via generic start RPC, unauthorized membership insert/update, answer-key leakage, session/submission access, and anonymous privilege attempts.
F. Table-by-table grant hardening: remove only confirmed unnecessary privileges after tracing client and SECURITY DEFINER functions; retain minimum SELECT/EXECUTE/INSERT/UPDATE needed by supported flows.
G. Produce read-only preflight, backup/rollback plan, deployment order, and explicit approval gate.

## Candidate migration review
`20261219191000_k53_school_content_individual_assignment_rls.sql` introduces assignment-aware SELECT policies for content versions, questions, templates, options, and media. Disposable tests must confirm intended global practice access, same-school owner/instructor visibility, assigned learner access, cross-school denial, and no answer-key exposure. Inspect permissive policy combinations for bypasses.

## Current decision
NOT READY TO APPLY. Missing migration source/effects and incomplete disposable replay/security verification are release blockers.
