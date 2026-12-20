# K53 Production Reconciliation — Execution Plan (Do Not Blind-Push)

Project: `uokpkonbobxsmhfkdxug`  
Branch: `feature/first-school-first-student-test-20261219`  
Prepared: 2026-12-20

## Current decision

**Do not run `supabase db push --include-all`, replay the full migration directory, or repair migration history yet.** Live and branch migration histories differ significantly; history repair changes only the ledger and does not execute SQL. Supabase documents these as separate operations. See https://supabase.com/docs/guides/deployment/database-migrations

## Confirmed live gaps from user-run SQL results

- `public.school_test_learner_assignments` is absent.
- Live assignment-related RPCs `k53_school_assign_test_to_learner` and `k53_start_school_test_session` were not found.
- Live published-content/template policies do not currently show learner-specific assignment gates.
- Live grants audit returned broad API-role grants, including anon TRUNCATE/TRIGGER/REFERENCES; do not blanket-revoke.
- Migration history includes live-only versions `20261215175029` and `20261219183232`; their exact effects must be recovered/verified before deciding on ledger reconciliation.
- Version `20261215175005` has a live name discrepancy against the branch migration.

## Existing candidate branch migrations

1. `20261219190000_k53_school_individual_test_assignments.sql`
   - Creates learner assignment table/index, RLS policies and assignment/start-session RPCs.
   - Depends on `schools`, `school_memberships`, `school_test_templates`, `test_templates`, `test_sessions`, and existing helper/RPC semantics.
2. `20261219191000_k53_school_content_individual_assignment_rls.sql`
   - Changes SELECT policies on content versions, questions, templates, options and media to assignment-aware predicates.
   - Must be validated against live policy names, columns and school-scoped content conventions before execution.

These files are **candidate migrations, not yet approved production SQL**. Do not execute them alone until prerequisite migration effects and table/function definitions are verified.

## Safe release sequence

1. Recover authoritative source/effects for the two live-only migrations and resolve the 20261215175005 naming mismatch.
2. Compare live table definitions, foreign keys, indexes, existing policy names and helper/RPC bodies against migration prerequisites.
3. Build one forward-only reconciliation migration that is idempotent where appropriate, preserves existing production data and only changes confirmed drift.
4. Replay the reconciliation on a disposable PostgreSQL/Supabase environment seeded with production-like schema (no real customer PII).
5. Run positive and negative acceptance tests:
   - manager assigns published school test to active learner in same school;
   - rejects wrong-school, inactive/non-learner, unpublished test, and unauthorized manager;
   - assigned learner starts session and sees linked questions/options/media;
   - unassigned learner cannot read/start that test;
   - instructor sees only permitted learners' sessions/submissions;
   - owner/learner cannot self-promote or alter another school's membership;
   - shared public approved content remains visible as designed;
   - app-required grants work and anon has no unnecessary destructive privileges.
6. Review exact SQL, backup/rollback plan and maintenance impact.
7. Obtain explicit production approval, then apply through a controlled migration path and immediately run smoke/negative tests.
8. Only after database validation: test real owner login, learner onboarding/email, assignment, test session, scoring and result. Merge/deploy remains a separate explicit approval.

## Why no live execution in this commit

The connected Supabase action previously denied live SQL inspection/execution permissions, and no authenticated database migration runner is available in this session. This commit is repository-side planning only; it does not alter Supabase production.


## Connected Supabase read-only verification (2026-12-20 follow-up)

The Supabase connector is now able to list the target project and inspect live schema metadata. Target confirmed: `uokpkonbobxsmhfkdxug` (`ekhaya-k53-platform`), active/healthy, under the Ekhaya Central Platform account.

- Live migration ledger is 17 entries. It includes both live-only migration names noted above; the source files for those exact versions are absent from the feature branch and default branch paths checked. Do not fabricate their effects or remove their ledger entries.
- Live schema confirms `schools` and `school_memberships`, with `test_templates.school_id` present and foreign-keyed to `schools.id`.
- Live schema does **not** expose `public.school_test_templates` or `public.school_test_learner_assignments`.
- Live schema confirms `test_sessions.school_id`, `test_sessions.learner_user_id`, `test_templates.status`, and the school/member role/status constraints needed for an assignment gate.
- Existing live SELECT policies are still broad for published content/templates: published templates are visible generally; published content/questions/options/media use published-content rules, without individual learner assignment checks.
- The candidate assignment migration was adjusted in branch commit `84210924dbc2bfdca8cf507595d30e5247a66e8a` to check `test_templates.school_id` directly rather than depend on the absent `school_test_templates` table. This is a repository change only, not a live migration.
- A read-only connector query returned policy metadata and table catalog; no production DDL/data was changed.

## Remaining blockers before production SQL
1. Recover exact SQL/source or independently verify effects for the live-only owner-bootstrap and school-content/status migrations. Their ledger names alone are not enough.
2. Review the assignment migration and assignment-aware RLS migration against live helper function definitions and app RPC expectations. In particular, verify `private.can_manage_school`, `private.is_platform_admin`, and the existing `k53_start_test_session` body/argument contract.
3. Run the full migration and tenant-boundary tests against a disposable Postgres replay, then create a forward-only production patch from the actual live state.
4. Production change remains approval-gated; no live migration was run by this follow-up.
