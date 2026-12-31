# Render K53 API implementation review

**Date:** 2026-12-31  
**Branch:** `migration/render-postgres-k53-only-20261230`  
**Review only:** no production change, DB migration, data copy or deployment.

## Existing implementation inspected

Files reviewed:
- `server/render-qa-api.mjs`
- `server/render-qa-auth-routes.mjs`
- `server/render-qa-session.mjs`
- `server/render-qa-authz.mjs`
- `server/render-qa-media-routes.mjs`
- `server/render-qa-private-storage.mjs`
- `server/render-qa-frontend-contract.test.mjs`

## Positive controls already in source
- API startup requires `K53_DATABASE_TARGET=render-qa` and a server-side PostgreSQL URL; refuses localhost and verifies the QA DB name in health.
- Auth exchange calls Supabase `auth.getUser(accessToken)` rather than trusting user ID/email/role supplied by browser, and requires a confirmed email.
- Render session token is 32 random bytes; only SHA-256 hash is stored, and session expiry/revocation/account status are checked.
- School-role middleware queries active membership and active school/account, rather than trusting client role claims.
- CORS is locked to a configured HTTPS frontend origin.
- Media endpoints require a Render session, validate image signatures/types and question ownership/editability for upload; learner retrieval checks assignment/membership.
- QA portal is explicit opt-in and client keeps the Render session token in memory, not local/session storage.

## Concrete remaining risks / gaps

1. **Identity mapping / account reconciliation:** exchange maps by normalized email and Supabase subject, but there is no completed reconciliation plan for existing user UUIDs, school memberships, invitation identities or duplicate email edge cases. Keep user/school/learner records unmigrated until a deterministic mapping and conflict report are defined.
2. **Session delivery and browser hardening:** the exchange response returns a bearer token to the frontend. In-memory storage limits persistence, but token is still accessible to JavaScript. Review CSP, XSS prevention, refresh/re-auth behavior, logout UX, throttling and token rotation before any real users. No automatic production auth replacement.
3. **Authorization coverage:** middleware exists, but routes must consistently use it. Review every builder, school, learner, attempt, assignment, snapshot and media endpoint for object-level ownership, role, and school scoping; negative cross-tenant tests must prove denial.
4. **Invitation/seat enforcement:** schema supports invitation states but full transactional invite create/accept/revoke, expiry, exact invitee identity, seat limits and replay prevention are not yet verified end-to-end.
5. **Private storage durability:** current adapter is local filesystem under `K53_RENDER_PRIVATE_MEDIA_DIR`. It is only durable if backed by a correctly configured persistent disk, and that configuration is not verified. A local path is not a safe assumption for ephemeral Render service storage. No migration of Supabase Storage objects or metadata has been tested.
6. **Media ownership and release rules:** upload query checks creator or active school staff and prevents edits when a question is in a completed test; still require tests for every role, shared/school-owned scope, released snapshots, assigned learner delivery, guessed IDs, orphan cleanup and object metadata integrity.
7. **App parity:** QA portal is a separate opt-in surface; normal app still uses Supabase. Existing server route implementation does not prove all app workflows or all 79 Supabase migrations have parity.

## Next gated work

- Add route-by-route permission matrix and negative tests across school roles/tenant boundaries.
- Define identity mapping and reconciliation dry-run; do not copy records yet.
- Choose verified durable private media backend and implement an isolated adapter test with upload/download/delete/checksum.
- Run server unit tests and full CI; use disposable PostgreSQL to test the full 001–011 SQL bundle and API integration.
- Keep Render QA database empty and Supabase active until those checks and a complete end-to-end school/learner workflow pass.
