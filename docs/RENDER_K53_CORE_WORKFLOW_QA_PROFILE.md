# Render K53 — Core workflow QA profile

**Target:** isolated Render QA database `ekhaya_k53_qa_db` only  
**Profile:** core school-to-learner workflow; not full Supabase parity  
**Branch:** `migration/render-postgres-k53-only-20261230`

## Included in this QA profile

The profile is limited to validating this workflow with synthetic QA accounts and data:

1. Native Render account registration, email verification, login, logout/session revocation and password recovery.
2. Create a school and manage its owner/admin/instructor/learner memberships.
3. Create draft tests and multiple-choice questions, set one correct option, categorize and preview content.
4. Publish a test as an immutable release snapshot.
5. Enroll a learner in the school and assign a published release.
6. Learner signs in, starts/resumes an assigned attempt, saves answers, submits and receives server-derived score/result history.
7. School staff review school-scoped assignments and results; learners see only their own attempts and results.
8. Record learner activity events where implemented.

## Required migrations

The profile applies the complete, ordered Render-specific migration bundle 001–014. The migrations establish the shared foundation used by the routes above, including school/content scope, immutable releases, assignment-release binding, server-side scoring, native authentication, activity/manual tables and pending-invitation uniqueness.

The migration bundle must be applied as a whole in order. Do not cherry-pick individual SQL files or replay Supabase migrations.

## Explicitly excluded from this QA profile

- Full parity with every Supabase migration, RLS policy, privileged RPC and production application contract.
- PDF/Word/CSV import and import provenance/quality workflows.
- Question-image upload or durable private media delivery. QA tests should use text-only questions; the API readiness field `privateMediaConfigured` must remain false unless a separately reviewed durable storage adapter is configured.
- Production data transfer, Supabase account/password-hash transfer, production identity changes, and any cutover of existing staging/live-pilot services.
- Production readiness, paid storage provisioning, and any claim that all study-time/single-device controls are implemented.

## Security conditions

- Render API is the only database client; never expose database credentials to browser code.
- All tests use synthetic QA accounts and content.
- Verify session identity server-side and enforce active school membership/role and record ownership on every request.
- Learner payloads must not expose correct-answer flags; grading must be performed server-side against immutable release snapshots.
- Cross-school denial and learner data-isolation tests are mandatory.
- The DB migration URL is restricted to the isolated Render QA database. The migration runner independently verifies database name `ekhaya_k53_qa_db`.
- No change to production, existing staging or the live pilot is permitted by this profile.

## Acceptance evidence required after apply

1. Migration ledger contains all 14 expected filenames with matching checksums.
2. Catalog verification confirms required `k53_app` tables, constraints, indexes and functions.
3. Native auth, school, builder, publish, learner assignment, attempt, scoring and results route tests pass against PostgreSQL.
4. Cross-school and answer-key secrecy tests pass.
5. QA API readiness reports the exact QA database. Frontend browser smoke test completes the workflow using synthetic accounts.
6. Media/import limitations remain visible and are not represented as completed.

## Decision

This profile is an intentionally narrower QA validation scope. Passing it does not certify full Supabase parity or authorize a production/staging cutover. The full-parity gate remains separate.
