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


## 2027-01-02 schema parity audit update

Repository tree comparison found **79 Supabase migration files** and **12 Render-specific SQL migration files**. The Render bundle is a purpose-built foundation, not a one-to-one conversion of the Supabase migration history. The QA database remains empty; no schema or data was applied.

### Evidence-based capability comparison

| Capability | Supabase source evidence | Render SQL evidence | Status |
|---|---|---|---|
| Users, schools, memberships, invitations, audit | Platform foundation and subsequent school/invitation migrations | 001–002 | Partial structural counterpart; identity and authorization behavior not yet proven equivalent |
| Builder tests/questions/options | Platform foundation and 2026-12-30 builder migrations | 001 | Partial; route-level authoring, edit, preview and publish parity needs acceptance tests |
| Categories and school-scoped content | Content categories, school authoring/ownership and category status migrations | 007 | Partial; source approval and policy semantics require route-level proof |
| Immutable releases | Test-template release hardening and independent test library | 008 | Partial; snapshot tables and locks exist, full visibility rules unproven |
| Assignments, attempts, answers | Assignment, learner-start, drafts and submission-integrity migrations | 003–005, 009 | Partial; schema/integrity counterparts exist, not all RPC and policy behaviors |
| Submission/scoring/results | Submission scoring and result/reporting hardening | 010–011 | Partial; database guard and immutable result capture exist, all reporting and feedback behavior unproven |
| Native authentication | Supabase Auth-backed identities and invitation flows | 002, 012 | Partial; verification/reset/session/invitation end-to-end parity not proven |
| Private question/option media | Question media, option media and storage cleanup queue migrations; private Storage bucket | No dedicated media metadata/cleanup migration; API review describes local filesystem adapter | **Gap.** Durable private storage and lifecycle parity not established. QA readiness reports `privateMediaConfigured:false`. |
| School study manual | `20261224170000_k53_school_study_manual.sql` | No matching table in 12 Render SQL files | **Gap in schema bundle** |
| Learner login/activity reporting | `20261225100000_k53_learner_login_activity.sql` | Audit events exist, but no explicit learner activity event table identified | **Gap / not equivalent by evidence** |
| Import drafts | Imported question drafts and school Elevate import migrations | No matching import-draft schema identified | **Gap in schema bundle** |
| Study-time and device/session controls | Study-time enforcement and single-device/device-guard migrations | No direct equivalents identified in the 12 SQL files | **Gap / requires design and tests** |
| RLS, grants and Edge Functions | Extensive RLS, function ACLs, Auth/Storage and Edge Function dependencies | Server-side API security model | Different security model; route-by-route authorization and negative cross-school tests required |

### Required next work

1. Create a complete route-by-route permission matrix for builder, schools, invitations, learners, assignments, attempts, results and media.
2. Design Render equivalents or explicitly retire the study manual, learner activity, import-draft, study-time and device-control capabilities.
3. Complete deterministic identity reconciliation for existing users, memberships and invitations; do not merge accounts on email alone without a reviewed conflict policy.
4. Select and test durable private object storage with signed delivery, ownership checks and cleanup.
5. Replay the reviewed schema on a disposable PostgreSQL database, then run positive and negative API contracts.
6. Test the full workflow: create/edit question, set correct answer, upload image, preview, publish, assign to school, enroll learner, verified login, attempt, submit, score and report.

**Safety decision:** Do not apply the Render migrations to the real QA database yet. Keep the migration parity gate closed until the gaps above are implemented and tested or formally documented as out of scope. Keep Supabase and existing staging/live pilot untouched.


### Render API route inventory checked on 2027-01-02

The route modules expose the following current QA API surface:

- **Account:** current user, schools, logout.
- **Builder:** list/create/update/delete tests; list/create/update/delete questions; attach/remove questions; preview; publish.
- **Categories:** list/create/update.
- **Schools:** list, members, invitations, membership updates, results.
- **Learners:** list/enroll learners, assign tests, list school assignments, learner's own assignments.
- **Attempts:** start, read questions/answers, save answers, submit, view own history/results.
- **Media:** upload question image and retrieve images through question/test/attempt contexts.
- **Native auth:** signup, email verification, login, forgot password and reset password.

This is a useful end-to-end route foundation, but it does not close the schema and service gaps above. In particular, the inspected route list does not show school study-manual management, learner activity reporting, import-draft processing, invitation accept/revoke lifecycle endpoints, or explicit study-time/device-session management endpoints. Those may exist elsewhere only if independently evidenced; they must not be assumed.

The school invitation route currently exists, but the inspected handler signature does not establish a completed invitation lifecycle. The native auth module calls Resend, but no successful real verification/reset email delivery has yet been recorded. The media route exists, but the configured storage is not yet durable: QA readiness still reports `privateMediaConfigured:false`.

**Route conclusion:** the core create/edit/preview/publish → school assignment → learner attempt → result path has route-level building blocks. It is not yet accepted as a complete school-to-learner workflow until disposable PostgreSQL and browser acceptance cover all roles, authorization denials, email delivery and private media.


## 2027-01-02 Render QA implementation update

### Study manual and learner activity

Render migration `013_study_manual_and_learner_activity.sql` now adds school-scoped manual chapters and learner activity events. QA routes provide staff authoring, learner-visible published chapters, authenticated activity recording, learner self-history and same-school staff reporting. Native Render login records a login event. Unit/source tests and disposable PostgreSQL migration replay pass on commit `b9d5c0af4688700066ca0e6c3698b6fb57a6142b`.

### Private media: hosting decision required

The current filesystem adapter is intentionally fail-closed when `K53_RENDER_PRIVATE_MEDIA_DIR` is absent. The QA API service currently runs on Render's Free web-service plan, which has an ephemeral filesystem and cannot attach a persistent disk. Therefore setting a directory environment variable alone would **not** make question images durable.

Render documents persistent disks as available only to paid web services; disk storage is priced separately at $0.25/GB/month. The QA service would need a paid compute plan plus a disk mounted at `/var/data`, with `K53_RENDER_PRIVATE_MEDIA_DIR=/var/data/k53-private-media`, before this adapter can be considered durable. Render disks are single-instance and are only mounted at runtime. No service plan or storage resource has been changed and no additional cost has been incurred.

**Gate:** keep media uploads disabled on this QA service until a paid disk is explicitly approved, attached and verified across a redeploy/restart. Alternatively, implement and test a private object-storage adapter after its provider and credentials are approved. Do not use public object URLs.

### Current QA validation

- Migration 013 passes the sequential migration inventory and disposable PostgreSQL replay.
- K53 CI build, learner browser journey, public practice journey and Postgres contracts passed.
- Render QA source checks and secret scanning passed.
- The real Render QA database remains empty; migration 013 has not been applied there.
- The new API routes have not yet been deployed to Render QA.
