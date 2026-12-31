# Render K53 auth, tenant and media contract review

**Review date:** 2026-12-31  
**Branch:** `migration/render-postgres-k53-only-20261230`  
**Scope:** Read-only source inspection; no database apply, data import, app cutover or deployment.

## Findings from current Render SQL

### 001 — Builder domain
- Defines builder tests, questions, option rows, test-question mapping and basic owner-created indexes.
- Question media is represented by `image_path`, documented as an opaque private-media object key.
- Option rows currently store `is_correct` in the domain table. This is acceptable only if the database is never exposed to learner/client reads and the trusted API explicitly omits answer keys. A schema comment is not a security boundary.
- File itself states it is not a Supabase schema replay and depends on a Render API server-side identity/authorization layer.

### 002 — Identity and school sessions
- Defines users, provider identity mapping, hashed bearer sessions, schools, memberships, invitation token hashes and server-authored audit events.
- Explicitly excludes Supabase Auth password/hash import.
- Invitations include role, expiration, acceptance/revocation timestamps, but the DDL alone does not implement atomic acceptance, exact email match, role/seat limits, single-use enforcement or mail delivery. Those must exist in trusted API transactions and tests.
- Session schema stores token hashes and expiry/revocation, but doesn't by itself prove secure token generation, cookie/header protections, CSRF strategy, login verification, reset flow, rate limits or device/session lease enforcement.
- Membership table has owner/admin/instructor/learner roles. DDL does not define the permission matrix or stop cross-school access; every API query must scope by validated membership and school.

### 007 — School content scope and categories
- Adds shared vs school-owned records, category and moderation/source fields, and a trigger to reject incompatible test/question scope and non-approved questions.
- Scope consistency constraints are useful, but do not establish read/write tenant authorization for API routes.
- Migration notes school-owned test content may use school questions or approved shared questions. Confirm this behavior matches current app and Supabase policies exactly.
- Need explicit migration handling for legacy content, categories, imported source provenance, image paths and any existing school ownership before import.

## Required API security contract before schema apply/cutover

1. **Trusted server only:** Render PostgreSQL credentials are server-only. No direct browser connection, no SQL connection string in Vite/client bundle, no client-supplied role/user ID trusted.
2. **Session:** Generate high-entropy opaque tokens; store only SHA-256 token hash; set secure HttpOnly SameSite cookies or a reviewed equivalent; enforce expiry, revocation, rotation, CSRF protections where cookie-authenticated, rate limiting, email verification and reset flows.
3. **Identity:** Map existing Supabase user UUID/email to Render users with a deterministic reconciliation plan. Do not import passwords or Auth hashes. Decide migration login/verification/reset experience and test duplicate/case-normalized email behavior.
4. **School membership:** Resolve school role server-side for each request. Enforce active school, active membership, seat/role limits, owner/admin/instructor/learner permissions and tenant scope. Audit privileged changes.
5. **Invitations:** Hash one-time token, enforce expiry/revocation, exact normalized invitee email, allowed role, active school, seat limits, single acceptance and atomic user/membership/invitation updates. Do not expose token hashes or permit user-selected role elevation.
6. **Answer-key isolation:** Separate learner-facing question reads from answer-key/admin reads. Never return `is_correct` to learner routes. Score server-side from immutable release snapshot; test cross-role leakage.
7. **Media:** `image_path` must be an opaque storage key, not a public URL or filesystem path. Choose storage provider; enforce school/test/question ownership at upload and retrieval; use signed short-lived delivery for private content; validate MIME/bytes/dimensions; migrate object metadata and verify checksums; clean orphaned files safely.
8. **Tenant testing:** Add negative tests for owner/admin/instructor/learner crossing schools, inactive/suspended memberships, guessed IDs, invitation replay, expired/revoked tokens, role escalation, answer-key API leakage and private media access.

## Current decision

The SQL provides a reasonable starting data model, but **auth/session behavior, role enforcement, invitation acceptance, API route contracts and media storage are not implemented/verified by these SQL files alone**. Treat them as blockers, not as assumed parity. Keep Supabase active and Render QA empty until these contracts and tests are ready.
