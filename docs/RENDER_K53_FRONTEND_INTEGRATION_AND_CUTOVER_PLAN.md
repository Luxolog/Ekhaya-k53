# Ekhaya K53 Render QA frontend/API integration plan

Scope: Render QA migration branch only. No live pilot, production deploy, Supabase teardown, or production data mutation.

## Current source status
- QA Express API scaffold and database identity guard.
- Session resolver, account endpoints, builder endpoints, school membership endpoints.
- Learner roster, published-test assignment, learner attempt/save/resume/submit/history APIs.
- Private question-media proxy interface (storage adapter not configured).
- SQL source for builder domain, identity/school/session, assignments, and learner attempts.
- Supabase frontend/auth/storage remains the active application integration.

## Integration sequence
1. Schema preflight and apply using documented trusted runner and Render QA connection only. Run migration harness dry-run first; verify database identity, target guard, checksums, transaction boundaries. Apply migrations 001–004 in order; record ledger; run catalog verification. Do not use the read-only Render query tool for DDL.
2. Authentication bridge: server-side verification of Supabase JWT issuer, audience, signature/JWKS and verified subject, temporarily in QA only. Map verified identity to local QA user; never accept user ID or role from request body. Add session rotation/revocation and suspension tests. No public login/signup until email verification, password reset, rate limiting and identity lifecycle are complete.
3. Feature-flagged Render QA frontend client, disabled by default. Never switch production to Render with a client-side toggle. Typed API methods for account, builder, school, learner, assignments, attempts, history and media. Keep Supabase path as rollback until parity gates pass.
4. Screen integration: question bank/test builder; school dashboard and learner roster; learner dashboard; test runner with authenticated image proxy, autosave/resume, submit, results/history. Correct answer flags and scoring stay server-side.
5. Private image storage adapter and server credentials; copy media preserving source path mapping/checksums; no public bucket URLs or frontend secrets; test cross-school/unauthorized media access.
6. Automated gates: route and authz tests; Render QA integration tests with synthetic users/schools/questions; rollback, duplicate assignment, autosave, double submit, score consistency, audit records; cross-school, suspended/revoked/expired session, owner protection, instructor access; full staff-create/publish/assign to learner-start/save/resume/submit/history E2E.
7. QA sign-off and data reconciliation. Explicit approval required before live/production deployment or cutover. Supabase remains rollback until verified cutover and agreed retention window.

## Blockers
- SQL migrations are source only; Render QA tables not applied.
- Frontend not wired to new endpoints.
- External identity onboarding and Supabase JWT bridge not implemented.
- Private media adapter not configured.
- School owner provisioning and invitation token/email acceptance not implemented.
- Full integration/E2E tests not run.
- Supabase RPCs, Edge Functions, Storage, RLS policies and source data need explicit parity inventory/conversion.

## Immediate safe action
Run source tests/static checks, review SQL dependencies, and produce a trusted-runner invocation/config template without credentials in tracked files. Apply schema to QA only through a write-capable runner.
