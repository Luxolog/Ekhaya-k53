# Render K53 QA Schema v2 — Domain Design & Contract Test Plan

**Date:** 2026-12-30  
**Branch:** `migration/render-postgres-k53-only-20261230`  
**Status:** Design/contract preparation only; no database writes or deployments.

## Important repo finding

The branch already has server-side Render QA routes for account, builder, school, learner assignment, learner attempt and private media, plus isolated source tests. They are scaffolding, not a complete feature parity implementation. Migration 001–006 currently has basic builder/identity/assignment/attempt entities, but it has no school-scoped builder test ownership, question categories, publish version/immutable release model, media object metadata, study/import/manual domains, durable invite verification, or activity/device policy schema.

The next schema version should strengthen these existing route contracts rather than create a second parallel builder model.

## Proposed ordered migrations

### 007 — School ownership and content scope
- Add `school_id` nullable to builder tests/questions where platform-owned shared content is supported.
- Add explicit owner scope enum/marker: platform-shared vs school-owned; reject contradictory null/ID combinations.
- Add school-scoped category table, normalized unique category name/code per owner scope, active/archive state.
- Add question category FK, source/provenance/import reference and moderation status.
- Add ownership consistency constraints or triggers for test→question links and assignment→test/learner school tuples.
- Acceptance: school A cannot link or edit school B content; platform-shared approved questions can only be reused under explicit policy.

### 008 — Test draft/release lifecycle and immutable snapshots
- Extend builder test status from draft/completed to draft/preview-ready/published/archived (keep migration compatibility explicit).
- Add test version/release records, published question order snapshots, publication metadata, author/reviewer and validation result.
- Store release-specific question/option snapshot references so question bank edits do not alter already published tests.
- Add publish validation constraints: required question count policy (pilot target 65–70), each item 2–6 options and exactly one correct choice, no duplicate links/order, valid image/category, complete owner scope.
- Acceptance: draft remains editable; published release is immutable; editing a bank question creates a new revision or leaves old release intact; preview never exposes learner assignment or score.

### 009 — Private media metadata and lifecycle
- Add media object table with opaque object key, media type, byte size, checksum, dimensions, alt/caption, uploader, ownership scope, scan/review status, lifecycle and created/deleted timestamps.
- Link question/option media through FK, not arbitrary URL; add cleanup queue and upload reservation/completion state.
- Storage adapter contract: private object store only, allowlist image formats, size cap, checksum/content-type verification, safe orphan cleanup; API must verify school/test/question access before serving bytes.
- Acceptance: unauthorized school/learner receives denial even with known object key; no public URL or DB credential leaks; uploaded image survives builder edit and displays in preview/learner test.

### 010 — Assignment and learner roster integrity
- Enforce active learner membership in same school as assignment; test must be published and either school-owned by that school or explicitly shared.
- Store assigned-by role/audit, assignment policy, availability window, attempt limit, withdrawal reason and assignment history.
- Do not UPSERT-reset assignments with attempt history; create an explicit change event or new assignment version.
- Acceptance: wrong-school, inactive learner, instructor outside roster, draft/unpublished test, shared-content policy mismatch and repeat assignment all get deterministic safe outcomes.

### 011 — Durable attempt, draft and result history
- Add attempt release/version pointer, started/resumed/expiry timestamps, server-calculated marks, pass status, submission idempotency key, immutable submitted payload and result review state.
- Add answer draft revision/save time and optional client sequence for safe retries; retain one answer per question.
- Add test-question FK against immutable published release snapshot, not mutable draft bank rows.
- Acceptance: refresh resumes; retry does not duplicate; concurrent submit yields one final result; client-supplied score/correctness is ignored; submitted answers are immutable.

### 012 — School activity, study time and device/session guard
- Add activity event ledger, server-side study-time intervals/aggregation, school policy settings, active learner device/session registry and revocation.
- Avoid raw device fingerprint as identity; use opaque session/device IDs and minimal metadata.
- Enforce policy in server API transactions, not by trusting browser clocks.
- Acceptance: time values come from server; concurrent device policy is deterministic; revoked session blocked; instructor/owner reports only their own school.

### 013 — Import provenance and study manual
- Add import batch/source metadata, draft rows, review/approval/rejection state, duplicate-source detection and school ownership.
- Add study manual sections/pages/assets with school/shared scope, ordering, publication and private media references.
- Acceptance: imports never become learner-visible without review/publish; cross-school manual/import access denied; source traceability preserved.

## Runtime database security requirements

- Separate migration role from API runtime role; runtime must not own schema or have DDL privileges.
- No browser connection or public DB credentials. API must use parameterized SQL and verified server session.
- Establish exact table/sequence/function grants and prove API operations still work under least privilege.
- School/role/record checks remain in route/service logic and transactional SQL; avoid relying on client-supplied school/user IDs.
- Add CSRF protection for cookie sessions, rate limiting for auth/invite/media endpoints, verified email/recovery lifecycle and audit.
- No Supabase Auth password hash transfer without a reviewed secure identity plan.

## Contract test suite (must run against disposable PostgreSQL)

1. Migration replay from clean DB and from prior 001–006 state; checksums and verification scripts pass.
2. Category create/rename/archive and question association with duplicate and cross-owner denial.
3. Builder create/edit/save/reload; exactly one correct option; 2–6 option validation; question image lifecycle.
4. Test preview ordering and publish gate; published snapshot immutability under later bank edits.
5. School owner/admin/instructor/learner authorization matrix and cross-school denial for every endpoint/table/media.
6. Assignment requires active learner in matching school and published test allowed for that school.
7. Learner start/resume/save/submit/score/history; answer option must belong to question in release; answer key never included in learner JSON.
8. Duplicate/retry/concurrent start, answer save and submit idempotency tests.
9. Media upload metadata, object adapter error, private cache headers, object key traversal/URL injection denial, wrong-school access.
10. Invitation expiry, exact email binding, one-time acceptance, revoked/used token denial; no public signup until verified.
11. Study-time server timestamps, single-device session enforcement and revocation.
12. Import/manual publication and shared-vs-school access rules.
13. Runtime DB role cannot DDL, bypass tenant checks, read answer keys directly or call privileged maintenance functions.
14. Full browser builder→school assign→learner test→submit→results E2E and existing frontend build.

## Gate

Do not apply 007+ or connect frontend until DDL and contracts are implemented and reviewed. The current migration runner requires the explicit parity confirmation environment flag; that flag is a safety gate only, not a substitute for actual schema readiness or user approval. QA only; Supabase untouched.
