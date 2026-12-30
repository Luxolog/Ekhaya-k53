# Ekhaya K53 Supabase → Render Feature and Data Reconciliation Matrix

**Date:** 2026-12-30  
**Branch:** `migration/render-postgres-k53-only-20261230`  
**Scope:** Staging/QA migration planning only  
**Evidence basis:** Repository Supabase migration history (20261215174942 through 202612300004), Render migrations 001–006, Render authorization contract, schema preflight, source compatibility and schema gap audits.

## Executive result

Render's current 001–006 SQL bundle is a **starter schema, not feature parity**. The Render QA database was confirmed empty at the last read-only catalog check. No migration was installed and no application was connected.

Supabase K53 has accumulated features beyond basic question/test records: school and learner identities, membership/invitations, roles and tenant ownership, content authoring/import/edit/publish, private question and option media, assignments, durable answer drafts/session recovery, scoring/submission/review, activity/study-time/device enforcement, independent test library, and fast/paged question-bank dashboard operations. Supabase also supplies Auth, Storage, RLS/PostgREST request identity and RPC access control. Those are services/contracts to replace, not SQL tables to copy.

## Feature parity matrix

Status key: **Partial** = Render schema has a related primitive but not equivalent workflow/security. **Missing** = no equivalent in migrations 001–006. **Platform replacement required** = Supabase-managed feature must be implemented outside plain PostgreSQL.

| Supabase feature area / source migration evidence | Required Render equivalent | Render 001–006 status | Priority / acceptance |
|---|---|---|---|
| Platform foundation, users, schools, memberships, sessions, audit (`15174942`, `002`) | Tenant-aware identity, school/member role/status, session lifecycle, audit | Partial | P0: school isolation, revoked/expired session denial |
| Supabase Auth, school email identity, invitations, atomic accept, exact email binding, token hash privacy (`16130000`, `16150000`, `16153000`, `16170000`, `16233000`, `16234000`) | Server-managed registration/login/verification/recovery/invite, hashed tokens, secure session cookies, revocation | Platform replacement required; schema has invite/session primitives | P0: real email/invite flow, expiry, replay, wrong-email and revoked-session tests |
| Roles, admin elevation, membership role hardening, role limits (`16181000`, `17100000`, `23150000`) | Explicit role allowlist, school owner/instructor/learner invariants, server-side authorization | Partial | P0: prevent self-promotion/owner mutation/cross-school role edits |
| School branding/white-label and domains (`16090000`, `24140000`) | School profile, brand assets/host/domain metadata and ownership | Missing/partial | P1: school branding persisted and isolated |
| Test templates, admin CRUD, test-template release/publish hardening, question-count ranges and publish gates (`15175807`, `16160000`, `16190000`, `27220000`) | Draft/create/edit/preview/order/validate/publish/unpublish, version locks, count and content gates | Partial | P0: author→preview→publish workflow; prevent published mutation |
| Question bank authoring/editing, answer-key selection, quality gates, import history, variable options, category/status indexes and paged/summary/fast-path RPCs (`15175528`, `15182110`, `15182114`, `15182119`, `15182123`, `16184000`, `24150000`, `27140000`, `27190000`, `27200000`, `28100000`, `300001`, `300002`, `300003`) | Categories, question text, 2–6+ configurable choices, exactly one correct answer, image/caption/dimensions, draft/edit/history, efficient paginated list/filter/status | Partial; category/media/edit flows absent or incomplete | P0: create/edit/save question, choose correct option, category, image upload/display; list pagination and performance |
| Protect answer keys and completed-test review (`15175051`, `15175640`, `21140000`) | Keep correct answers server-side; learner review/feedback policy by test state and school settings | Partial | P0: never expose answer key before allowed review; test immediate feedback and post-submit review separately |
| Question and option media, captions, storage cleanup queue, private learner image delivery/publish (`15180257`, `16185000`, `16191000`, `300004`) | Private object storage, metadata, authenticated access, signed/proxy delivery, upload validation, orphan cleanup and image lifecycle | Missing; PostgreSQL cannot replace Storage | P0: assigned learner can view authorized image; wrong-school/unassigned/direct-object request denied |
| School test assignment, instructor↔learner assignment, individual learner test assignment, central test assignment/policy fixes (`16093000`, `16110000`, `19190000`, `19191000`, `23190000`) | School-owned test assignment to active learner, instructor learner roster, assignment history and secure start gate | Partial (basic assignment primitives only) | P0: assignment/start/resume must reject wrong school, inactive learner, unassigned learner and unpublished test |
| School-scoped content ownership, published tenant isolation and status/content RPCs (`17120000`, `19170000`, `23100000`) | Canonical school ownership for tests/questions/content versions; shared vs school-owned visibility and consistent child/media policy | Missing/partial | P0: content ownership backfill/preflight, cross-school and linked-row denial tests |
| Instructor assessment scope and owner reporting/submission visibility (`16183000`, `23170000`, `23180000`) | Instructor sees assigned learners; owner/admin reporting scope; safe session, answer and result visibility | Partial | P0: cross-school and unassigned learner result access denied |
| Submission integrity, one answer per question, saved draft submission, expiry and recovery (`15184016`, `16202000`, `16213000`, `16220000`, `28133000`, `28135000`) | Durable answer draft, autosave, resume/retry, exactly one answer per item, atomic final submit, expiry/recovery and immutable submitted attempt | Partial | P0: refresh/resume, duplicate answer, retry race, deadline and final-submit integrity tests |
| Scoring, marks, results and independent test submission (`24120000`, `28120000`, `28134000`) | Server-side score/marks, attempt history, result/review view, independent test library and test lifecycle | Partial | P0: score calculated server-side, stored result, retake semantics and immutable history |
| Learner activity/login events, study-time and single-device enforcement (`25100000`, `23120000`, `23130000`, `23140000`) | Activity audit, school-configured study-time tracking, device/session guard with safe privileged checks | Missing/partial | P1: policy settings, server timestamps, concurrent device/login denial and owner reporting |
| Imported question drafts, Elevate imports, school study manual (`16180000`, `24160000`, `24170000`, `24130000`) | Source/provenance, review status, school-specific import drafts, manual pages/assets and visibility rules | Missing | P1: imports remain drafts until reviewed; school-specific manual/content boundaries |
| Table grants, RLS policies, RPC signatures/search_path/execute ACLs | Least-privilege Render app DB role + explicit server API authorization; migrations separate from runtime role | Render runner supports DDL but app contract incomplete | P0: privilege matrix, function/RPC equivalent contracts and positive/negative security tests |
| Supabase PostgREST JWT context and Edge Functions | Server API routes with verified session context, validated input, CSRF/rate limits and transaction boundaries | Missing | P0: browser never gets DB credentials; every route authorizes using trusted session and current school membership |

## Current Render migration coverage (six files)

- **001** builder domain: basic questions/tests/options/order.
- **002** identity/school/session foundation and creator FKs.
- **003** learner assignment primitives.
- **004** learner attempts and answer records.
- **005** attempt-answer integrity.
- **006** published/completed and assignment-history locks.

These cover foundational entities and a few integrity rules only. They do not implement the full Supabase feature behavior listed above.

## Reconciliation rules

1. Use the full Supabase migration history and read-only catalog/effect audits as the source evidence; do not replay the Supabase migration folder wholesale on Render.
2. Treat every SQL migration as a set of effects (tables, columns, constraints, indexes, policies, grants, triggers, RPC bodies, storage assumptions), not as a ledger filename.
3. Build a reviewed Render desired-state schema plus API/Auth/media contracts; distinguish data model from behavior and service dependencies.
4. Prepare schema in domain slices with acceptance tests before applying to QA: identity/tenant → content builder/media → test assignment → learner attempts/drafts → submission/scoring/review → activity/reporting/import/manual.
5. Use separate runtime credentials with least privilege. The migration connection must never be used by the web app.
6. Preserve Supabase as untouched rollback source. Do not transfer identity/password data or private media until mapping, consent/security and verification plans exist.
7. No staging branch switch/deployment or production/live change is authorized by this matrix.

## Go/no-go

**NO-GO for schema apply or frontend cutover at present.** The Render bundle needs feature-complete DDL, API/Auth/media replacements, ownership/authorization contracts, and passing end-to-end/security tests. The new runner guard prevents accidental apply while this review is incomplete.

## Next implementation slice

Prepare a Render-specific **domain schema v2** (new numbered SQL migrations) covering the missing categories, question-media metadata, test draft/publish/version lifecycle, assignment enforcement, durable learner drafts/submission/results and activity/import/manual structures. Before apply, pair each table/constraint with contract tests and a reviewed API route map. No live Supabase or production writes.
