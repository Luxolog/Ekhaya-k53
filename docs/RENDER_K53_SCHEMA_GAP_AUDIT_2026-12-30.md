# Render K53 QA Schema Gap Audit — 2026-12-30

Branch: `migration/render-postgres-k53-only-20261230`
Target: isolated Render QA only
Status: inspection completed; no database writes

## Confirmed current state

- GitHub source-check workflow passed on commit `c60715527cd63d08cbfd826c53df6c0045a41b00`.
- Render QA database identity is `ekhaya_k53_qa_db`, PostgreSQL 17.
- Read-only catalog query returns no non-system tables: schema bundle has not been installed.
- Render staging remains on its separate rebuild branch with auto-deploy disabled.
- Supabase remains untouched and is still the rollback source.

## Scope of current numbered bundle

The six numbered migrations currently cover:
- Basic question/test/options and test-question ordering.
- Users, identity records, sessions, schools, memberships, invitations and audit events.
- Learner assignments and assignment status.
- Learner attempts and saved answer records.
- Attempt-answer tuple and option/question integrity.
- Locks for completed/published content and assignment history.

This is a starter schema, not full K53 application parity.

## Gaps against QA schema preflight and authorization contract

Before the Render API can serve the complete K53 workflow, schema and implementation review must cover:

1. Question categories and category-to-question relationship.
2. Question media lifecycle, private object storage integration, authorization and upload/cleanup.
3. Test builder operations needed by the current dashboard, including draft editing, preview, ordering, publishing and school assignment.
4. Durable learner answer drafts, resume/retry semantics, submission, server-side scoring, result/review history.
5. Learner activity, study-time and any approved single-device/session enforcement.
6. Imported study manual and school-specific content provenance/visibility.
7. School isolation and role-specific ownership constraints throughout all tables and routes.
8. Identity bridge, email verification/recovery, session revocation, CSRF/rate limits and invite lifecycle.
9. Runtime least-privilege DB role and explicit grants; migration credentials must not be used by the web service.
10. Automated cross-school denial tests and full builder-to-learner end-to-end tests.

## Migration runner safety observations

- Runner checks explicit target `K53_MIGRATION_TARGET=render-qa`, a PostgreSQL URL, rejects localhost, and confirms database name before proceeding.
- It lists checksums during dry-run and records applied checksums after each migration.
- Existing migration files each own a transaction; runner correctly avoids wrapping them in a single outer transaction.
- Applying schema alone does not enable the app or establish parity.

## Next safe sequence

1. Confirm the GitHub workflow secret `RENDER_K53_QA_DATABASE_URL` is configured for the `render-qa` environment and is the QA external connection only.
2. Dispatch the manual workflow with `apply=false` and review target identity/checksums.
3. Reconcile the starter schema with the required K53 domains above; do not claim schema parity based only on migrations 001–006.
4. Apply only after the reviewed DDL has tests and the QA-only dry-run has passed.
5. Verify catalog objects, migration ledger, grants and contract tests.
6. Implement and test the Render API/auth/media parity before frontend connection or any staging cutover.

## Safety boundary

No DDL, data import, auth change, storage change, branch switch, staging deploy or production cutover was performed by this audit. Production changes still require explicit `APPROVE`.
