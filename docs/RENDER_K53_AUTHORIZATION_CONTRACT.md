# Render QA Authentication & Authorization Contract

Status: Render QA implementation contract for the isolated migration branch.
Native Render QA credentials, verification/recovery tokens and sessions are implemented in source and migration 012; they still require live database and email-flow verification. Supabase-backed staging/live services remain untouched as rollback. No production or existing staging cutover is authorized.

## Security boundary

- Browser/client code must never connect directly to Render PostgreSQL.
- Render API is the sole application DB client. Use a least-privilege database role for runtime; keep schema-owner/migration credentials separate.
- Do not trust user IDs, school IDs, role claims, learner IDs, or owner flags supplied in request bodies, query strings, or local storage.
- Every authenticated request resolves its actor from a server-verified session, then authorizes the requested action and record against current database membership.
- Do not put DB credentials, signing keys, session secrets, or service tokens in Vite variables or client bundles.

## Render QA identity model (implemented in source; live verification pending)

Use opaque UUID actor IDs that are independent of the identity provider's internal IDs:

- `k53_app.users(id, email_normalized, display_name, account_status, created_at, updated_at)`
- `k53_app.auth_identities(id, user_id, provider, provider_subject, email_verified, created_at)` with unique(provider, provider_subject)
- `k53_app.sessions(id, user_id, token_hash, created_at, expires_at, revoked_at, last_seen_at)`
- `k53_app.password_credentials(user_id, password_hash, password_changed_at)` only if the migration explicitly adopts local password authentication and a supported secure hash.
- `k53_app.school_memberships(school_id, user_id, role, status)` with role allowlist and one membership per school/user.

Do not copy Supabase Auth password hashes into an unverified local format. For initial staging, prefer a controlled account invite/password reset or a temporary verified identity-provider bridge. Email verification and recovery must be implemented before self-service auth is enabled.

Session tokens must be generated with a cryptographically secure random source, shown only once, stored as a hash server-side, expire, and support revocation. Cookie-based sessions should use HttpOnly, Secure, SameSite settings and CSRF protection for state-changing requests. Rate-limit login, recovery and invitation endpoints; avoid user-enumeration responses.

## Authorization rules

- Platform-owner/content-admin permissions are explicit server-side roles; never infer them from email or client state.
- School owner/admin: may manage only their own school and its active/invited membership.
- Instructor: may access only learners assigned to them and records from their school within their permitted role.
- Learner: may access only their own profile, assigned/published test content, own attempts, drafts and results.
- School membership must be active; suspended/removed users are denied.
- Every query that returns or mutates school data must include authorized school scope. Verify object ownership in the database, not just a UI route.
- Correct answer keys must be excluded from learner-facing payloads until server-side grading.
- Media retrieval must check the same content publication and school/learner access policy before streaming a private object or issuing a short-lived URL.

## API request lifecycle

1. Parse and validate input; reject unknown or oversized fields.
2. Authenticate session and load active actor status.
3. Resolve current role and membership from DB.
4. Authorize action + record + school scope.
5. Execute related writes in one DB transaction; use idempotency keys for retries where duplicate actions would be harmful.
6. Write audit event for privileged mutations and security-relevant events.
7. Return only role-appropriate fields; never return password hashes, session hashes, private media keys, or answer keys to learner routes.

## Required tests before enabling routes

- Unauthenticated, expired, revoked, suspended and invalid sessions denied.
- Forged actor/school/learner IDs cannot cross tenant boundary.
- School A owner/admin/instructor/learner cannot read or mutate School B.
- Instructor cannot read unassigned learners.
- Learner cannot see other learner sessions/results or answer keys.
- Invite tokens are one-time, expiring, hashed at rest, and role-limited.
- CSRF, rate-limit, login/recovery enumeration and cookie configuration checks.
- Media endpoint blocks unpublished/private content and cross-school access.
- Auth/account recovery, assignment, builder, publish, learner attempt/resume, scoring and history end-to-end tests.

## Implementation gate

The core identity/session implementation exists in Render QA source, but successful live DB and email operation is not yet proven. Keep the core workflow restricted to isolated QA until identity, membership, authorization denial, and end-to-end tests pass. Private media remains disabled without durable storage. This contract does not certify full Supabase parity. Do not deploy or connect the frontend to Render yet.
