# Ekhaya K53 — Pilot End-to-End Test Matrix

Status: Synthetic PostgreSQL runtime and mocked-browser learner journeys pass. Full browser-to-database acceptance, live migration reconciliation and verified K53 content remain outstanding.

## Test environment

- Project: `uokpkonbobxsmhfkdxug`
- Repository: `Luxolog/Ekhaya-k53`
- Branch: `foundation/supabase-central-k53`
- Use isolated pilot accounts and synthetic test data.
- Do not use real learner records for destructive tests.
- Do not mark a test passed based on code inspection alone.

## Role-based journeys

| ID | Role | Scenario | Expected result | Status |
|---|---|---|---|---|
| ADM-01 | Platform admin | Sign in | Admin dashboard loads for authorised role | Not run |
| ADM-02 | Platform admin | Open school list | Only permitted school records are shown | Not run |
| ADM-03 | Platform admin | Activate a pending school | Platform-admin-only RPC changes status | Blocked: migration pending |
| ADM-04 | Platform admin | Publish content version | Only fully approved and valid questions are released | Blocked: verified content needed |
| ADM-05 | Platform admin | Publish practice test | Test and linked content version pass database release gates | Blocked: migration/content pending |
| OWN-01 | School owner | Register school | Pending workspace and owner membership are created atomically | Blocked: live role test pending |
| OWN-02 | School owner | Configure branding | Logo, colours and contact details are saved for own school | Blocked: migrations/functions pending |
| OWN-03 | School owner | Invite admin/instructor/learner | Secure single-use link is created for active school | Blocked: function/migration pending |
| OWN-04 | School owner | Assign instructor to learner | Only active members in same school can be assigned | Blocked: migration pending |
| OWN-05 | School owner | Assign published test | Only centrally published tests can be assigned | Blocked: migration pending |
| ADM2-01 | School admin | Manage school team | Allowed role/status changes work; owner role cannot be assigned | Blocked: hardening migration pending |
| INS-01 | Instructor | Open instructor workspace | Only explicitly assigned learners are visible | Blocked: RLS migration pending |
| INS-02 | Instructor | Query another learner's results directly | RLS denies access | Blocked: RLS migration pending |
| LRN-01 | Learner | Register and verify email | Confirmed account can sign in | Not run |
| LRN-02 | Learner | Accept invitation | Exact invited email, verified account, active school and valid token required | Blocked: function/migration pending |
| LRN-03 | Learner | Open assigned test | Only tests assigned to active school are available | Blocked: migration/content pending |
| LRN-04 | Learner | Start timed test | Session starts with correct school and entitlement context | Blocked: migration/content pending |
| LRN-05 | Learner | Submit test | Score and pass/fail are calculated once | Not run |
| LRN-06 | Learner | Retrieve answer key before submission | Private key remains inaccessible | Not run |
| LRN-07 | Learner | Review completed test | Permitted answer review appears only after completion | Not run |

## Negative and boundary scenarios

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| NEG-01 | Expired invitation | Acceptance denied; invitation marked expired | Blocked |
| NEG-02 | Revoked invitation | Acceptance denied | Blocked |
| NEG-03 | Wrong invited email | Acceptance denied | Blocked |
| NEG-04 | Unverified invited account | Acceptance denied | Blocked |
| NEG-05 | Suspended school | New invitations and school test sessions denied | Blocked |
| NEG-06 | Instructor requests unassigned learner | No membership/profile/submission data returned | Blocked |
| NEG-07 | Learner belongs to two schools | Results and sessions remain filtered by selected school | Not run |
| NEG-08 | Repeated test submission | No duplicate score or entitlement consumption | Not run |
| NEG-09 | Expired test session | Submission rejected safely | Not run |
| NEG-10 | Missing answer key | Question cannot be approved or published | Not run |
| NEG-11 | Duplicate question assignment | Duplicate rejected | Not run |
| NEG-12 | Unpublished content version | Test publication rejected | Not run |
| NEG-13 | Non-admin changes school status | Denied by privileges and RLS | Blocked: hardening migration pending |
| NEG-14 | Owner promotes own membership to school_owner | Denied | Blocked: hardening migration pending |

## Evidence required for each passed test

Record:
- Test ID and date.
- Account role (never store passwords or tokens).
- Exact action and test data identifiers.
- Expected result.
- Actual result.
- Relevant screenshot or sanitized log.
- Database/RLS evidence where applicable.
- Pass/fail/blocker.
- Defect issue and fixing commit, if any.

## Release prerequisites

1. Reconcile migration history before running any migration push.
2. Review and approve the pending migration sequence.
3. Apply migrations only after explicit approval.
4. Configure `K53_ALLOWED_ORIGINS`, `OPENAI_API_KEY`, and `RESEND_API_KEY` where required.
5. Deploy Edge Functions only after explicit approval.
6. Verify official K53 content provenance and answer keys.
7. Run this matrix against the approved pilot environment.


## M1 learner POC — branch implementation evidence (16 Dec 2026)

Status: **IN PROGRESS — IMPLEMENTED IN BRANCH, NOT VERIFIED IN TEST ENVIRONMENT**

Branch-level learner journey includes:
- Published practice library with school assignment filtering.
- Server RPC session creation and server-issued expiry display.
- One-question-at-a-time player, previous/next navigation and answer state.
- Question and option image rendering using signed URLs.
- Server-side submission RPC and server-calculated result.
- Post-submission review RPC, scoped to the signed-in learner and submitted session.
- Practice template question count accepts 1–70 inclusive.

M1 hardening in this execution:
- Removed the browser-generated fallback expiry. The player now refuses to start the timed assessment when the server session expiry cannot be read.
- If result submission succeeds but review retrieval fails, the learner remains able to retry the idempotent submission RPC and retrieve the saved result/review instead of being shown an incomplete result screen.
- Added regression tests for both behaviours.

Automated source-level regression checks added:
- `tests/k53-release-contract.test.js`: server expiry must be used; client-estimated expiry fallback must not return; review failure must preserve a safe retry path.

Not verified / still blocked:
- Full synthetic learner journey against isolated PostgreSQL/Supabase.
- Runtime proof of answer-key non-disclosure and RLS across learners/schools.
- Duplicate submission and entitlement accounting under actual database execution.
- Session recovery after browser refresh and concurrent/repeated start behaviour.
- Timer expiry and late submission against the server database.
- Real approved K53 content and answer-key provenance.

Do not mark M1 verified until these runtime tests pass in an isolated environment. The live Supabase project has not been used for testing.

### M1 submission integrity hardening — branch implementation (16 Dec 2026)

- Added `20261216202000_k53_submission_integrity_hardening.sql` as an additive replacement for the submission RPC.
- Submission now rejects null/non-array payloads, malformed answer rows, repeated question IDs even when different options are selected, and question sets that do not exactly match the approved questions in the test.
- Scoring is blocked unless each approved question has exactly one correct answer key.
- Server remains authoritative for score, pass/fail and entitlement usage; client-supplied score/correctness fields are not accepted.
- Added source-contract regression coverage in `tests/k53-release-contract.test.js`.
- Status: branch code only. SQL migration has **not** been applied or replayed against PostgreSQL. Runtime validation, transaction rollback behaviour and RLS remain unverified.

### M1 durable answers and session recovery — branch implementation (16 Dec 2026)

- Added `20261216213000_k53_durable_answer_drafts_and_session_recovery.sql`.
- Learner answer drafts are stored in a dedicated table with direct table access revoked from client roles.
- Save RPC checks authenticated learner ownership, active session state, server expiry, approved question membership and option/question relationship.
- Read RPC returns only question and selected-option identifiers; it does not return answer keys or correctness.
- Added global and school-scoped start-or-resume RPCs. They lock the learner entitlement row and reuse an unexpired in-progress session in the matching scope.
- Learner portal now saves selections through the server RPC and attempts to restore the latest unexpired session and saved selections after refresh.
- Added source-contract regression checks for ownership, expiry, school scope and persistence wiring.

Status: **BRANCH IMPLEMENTATION ONLY — NOT VERIFIED AGAINST POSTGRESQL**. The SQL has not been replayed or applied. Concurrent-session guarantees, RLS behaviour, refresh recovery, and the interaction with the submission RPC still require isolated database tests. The existing submission RPC still accepts the submitted answer payload; draft-to-submission consistency must be validated in the runtime acceptance suite before M1 can be signed off.


### M1 submission/draft consistency and expiry correction — branch implementation (16 Dec 2026)

- Added `20261216220000_k53_submission_uses_saved_drafts_and_persists_expiry.sql`.
- Submission now requires the submitted question/option pairs to match the server-stored answer drafts exactly before scoring.
- Expired submission attempts update the session to `expired` and return a structured expiry response normally, allowing the status update to commit rather than raising an exception that rolls it back.
- Learner portal restores server-saved drafts when resuming a session returned by the start-or-resume RPC.
- Learner portal prevents answer selection and final submission while an answer save is pending, and handles the server expiry response without showing a result.
- Added source-contract regression tests for these behaviours.

Status: **IMPLEMENTED IN BRANCH — NOT VERIFIED AGAINST POSTGRESQL**. The new SQL migration has not been replayed or applied. Database syntax, RLS, transaction semantics, concurrency, and complete learner behaviour remain unverified until isolated PostgreSQL execution is available.


## M1 execution checkpoint — consolidated status (16 Dec 2026)

**Overall M1 status: IMPLEMENTED IN BRANCH — NOT VERIFIED IN ISOLATED TEST ENVIRONMENT.**

### Latest branch-level implementation
- Draft-backed submission consistency and persisted expiry response are implemented in the branch.
- Learner resume restores server-saved drafts and blocks final submission while a save is pending.
- Regression tests cover the newly added source contracts.
- M2 scope and entry criteria are documented in `docs/M2_LEARNER_ACCOUNTS_HANDOVER.md`; M2 implementation has not started.

### CI evidence at implementation checkpoint
At commit `30c6efcc5f1f00427380baae324548317a993d35`:
- K53 CI run `49763867324`: **success** (build and Edge Function type-check).
- Ekhaya Security Scanning run `49763867159`: **success** (secret scan; dependency review skipped because this was a push, not a pull request).

These checks validate the repository workflow, not PostgreSQL runtime behaviour.

### Remaining blockers
1. **BLOCKED — ENVIRONMENT OR SOURCE UNAVAILABLE:** Current execution environment has Node/npm but no Docker, Supabase CLI or psql. No isolated PostgreSQL replay was run.
2. **BLOCKED — ENVIRONMENT OR SOURCE UNAVAILABLE:** Live Supabase migration ledger contains `20261215175029 — restrict_platform_owner_bootstrap`; its original SQL is not present in the repository search results or the first 100 Actions artifacts inspected. Do not invent it or alter the live ledger.
3. **BLOCKED — ENVIRONMENT OR SOURCE UNAVAILABLE:** RLS, draft RPC, session concurrency, expiry, submission idempotency and full learner journey have not been exercised against PostgreSQL.
4. **BLOCKED — ENVIRONMENT OR SOURCE UNAVAILABLE:** No approved synthetic end-to-end database environment was available, so the 24-step learner acceptance scenario was not run.

### Production state
- No live migration was applied.
- No Supabase Auth settings were changed.
- No Edge Function or website deployment occurred.
- No paid branch or paid infrastructure was created.
- Production actions remain subject to separate explicit approval.

### M1 decision
Do not mark M1 complete. Continue with isolated database setup and authoritative recovery of the missing historical migration. Only after those prerequisites are met should the database/runtime acceptance suite be executed. M2 remains prepared only and must not begin until M1 passes.


### Disposable PostgreSQL replay evidence — 16 Dec 2026

- CI now starts a disposable PostgreSQL 15 service without creating a paid Supabase branch.
- Every checked-in migration file replays successfully with explicitly documented Supabase compatibility stubs.
- `supabase/tests/k53_database_contracts.sql` passes in that isolated service.
- K53 CI run `49766193751` and security scan `49766193768` passed at `90b5034121d0a6d9a607ce51fa031698603ac964`.

This closes the **repository SQL replay prerequisite** for a synthetic PostgreSQL environment. It does not close production migration reconciliation, because the live-only `20261215175029 restrict_platform_owner_bootstrap` SQL remains unrecovered. It also does not yet prove full authenticated RLS, concurrency, or browser-level learner acceptance. Continue M1 with synthetic database runtime tests; do not mark M1 accepted yet.


### Synthetic M1 PostgreSQL runtime tests — 16 Dec 2026

Added `supabase/tests/k53_m1_runtime_acceptance.sql` and wired it into the disposable PostgreSQL CI harness.

Passed runtime assertions using synthetic-only users, content and test data:
- Start-or-resume returns the same active personal session on repeat calls.
- Saved answer draft can be retrieved by its owner.
- Draft response contains no answer-key metadata.
- A submitted option that differs from the saved draft is rejected.
- Rejected submission leaves the session active and does not debit allowance.
- Correct submission is scored server-side and returns the expected 100% result for the synthetic one-question test.
- Repeated submission returns the existing result and does not debit allowance or write a second usage event.
- Expired submission persists `expired`, produces no result, and consumes no credit.
- A different learner cannot retrieve the first learner's saved drafts.

CI evidence at `182fd4097fa78ad32480c3b1efc9e67f3cf169db`:
- K53 CI run `49766606050`: **success** (build, Edge Function type-check, repository migration replay, database contracts and synthetic M1 runtime checks).
- Ekhaya Security Scanning run `49766606346`: **success**.

Scope limits: tests run as the database owner against synthetic PostgreSQL with Supabase compatibility stubs. They do not prove actual JWT/RLS enforcement, concurrent transaction races, school cross-tenant isolation, browser refresh/navigation, media loading, or parity with the live-only migration. M1 remains in progress until those remaining tests are completed.


### M1 school-scope and authenticated RLS runtime follow-up — 16 Dec 2026

The expanded synthetic runtime suite now also checks:
- Two distinct school tenants and separate learner membership.
- School A learner cannot start an assessment assigned only to School B.
- School start-or-resume returns the same session within one school.
- Personal, School A and School B sessions remain distinct.
- Authenticated learner sees only sessions in their own school scope.
- Authenticated learner can use the narrowly granted draft RPC but cannot directly read the private draft table.
- A second learner cannot read the first learner's saved drafts.

The first authenticated RLS run exposed a real missing table privilege: the session and answer RLS policies query `public.school_instructor_learners`, but authenticated users had no SELECT privilege on that table. Added additive migration `20261216230000_k53_instructor_assignment_table_grants.sql`, granting SELECT while preserving the table's own RLS read policy as the row filter.

At commit `4cf92e40327fc3ad671a18db7fe25d25e3e1ad36`:
- K53 CI run `49767586827`: **success** (build, Edge Function type-check, all repository migrations, database contracts, synthetic M1 runtime/RLS checks).
- Ekhaya Security Scanning run `49767586689`: **success**.

This closes the tested synthetic PostgreSQL behaviours listed above. It does not prove concurrent-start race behaviour under parallel transactions, Supabase production Auth/Storage parity, browser UI refresh/media/navigation, or the missing live-only bootstrap migration's effect. M1 remains in progress pending those acceptance items.


### Additional authenticated instructor and answer-key acceptance — 16 Dec 2026

The synthetic PostgreSQL suite was extended to verify:
- A normal learner cannot call the administrative answer-key read RPC.
- An instructor can read only their explicitly assigned learner record, assessment session, result and profile.
- An instructor cannot read unassigned learner sessions or results.
- The test harness grants authenticated access to the Supabase `auth.uid()` helper, matching the minimum schema/function access required for policy evaluation.

Latest CI evidence at `9e167f10412048d4c3da2d0891b9b25aba15f7d4`:
- K53 CI run `49767918501`: **success** (build, Edge Function type-check, PostgreSQL migration replay, database contracts and expanded synthetic M1 runtime/RLS suite).
- Ekhaya Security Scanning run `49767918588`: **success**.

M1 remains unaccepted pending concurrent transaction tests, real Supabase Auth/Storage parity, browser-level learner journey testing, and resolution of the live-only migration-history discrepancy.


### Latest M1 technical acceptance checkpoint — 16 Dec 2026

**Status: IMPLEMENTED IN BRANCH — SYNTHETIC TECHNICAL TESTS PASS; FULL INTEGRATED M1 ACCEPTANCE PENDING.**

Latest branch commit: `f3ad09e4e7371d4ff02216ecf8e3a29c85af4f66`

CI evidence:
- K53 CI run `49768758154`: **success** — unit/source tests, production build, Edge Function type-check, disposable PostgreSQL migration replay, database contracts, synthetic learner runtime/RLS tests and browser learner journey.
- Ekhaya Security Scanning run `49768758138`: **success**.
- Browser evidence artifact: [K53 learner browser acceptance screenshot](https://github.com/Luxolog/Ekhaya-k53/actions/runs/49768758154/artifacts/16983968631).

#### Passed synthetic PostgreSQL runtime coverage
- Server-issued session start/resume and school-specific session scope.
- Draft save/read and exact draft-to-submission matching.
- Server-side scoring, idempotent repeat submission and one-time entitlement debit.
- Expired-session rejection and persisted expiry state.
- Learner answer-key and draft-table privacy.
- Cross-learner and cross-school isolation.
- Instructor visibility limited to explicitly assigned learner profiles, sessions and results.
- Non-admin learner is denied the administrative answer-key RPC.

These tests replay repository migrations and call the actual SQL functions against disposable PostgreSQL. They use a synthetic Supabase compatibility layer and do not write to the live Supabase project.

#### Passed browser journey
The isolated Chromium test covers learner sign-in, school workspace, practice library, timed assessment, answer save, browser refresh and draft recovery, submission, result and post-submission review.

**Important limitation:** the browser test currently mocks the Supabase Auth/REST responses. The database runtime suite tests the real SQL functions separately. These two test layers have not yet been connected in one browser-to-PostgREST-to-PostgreSQL run. Therefore the browser result is not proof of live Supabase integration.

#### Remaining M1 acceptance blockers
1. Connect the browser journey to a disposable PostgREST instance backed by the same disposable PostgreSQL migration replay, using a synthetic signed learner JWT.
2. Add a parallel start/resume race test to verify only one active session is created for the same learner and school scope.
3. Recover the live-only migration `20261215175029 — restrict_platform_owner_bootstrap`; its source remains absent from the repository and must not be guessed or replaced with a no-op.
4. Verify the live Supabase migration ledger and branch migration sequence before any approved migration operation.
5. Obtain and approve authentic K53 question wording, images and answer keys. Synthetic fixtures must never be presented as official learning content.
6. Complete real Supabase Auth/Storage and pilot invitation/registration tests in an approved isolated environment.

#### Release and milestone decision
- M0 remains closed for branch development only; production migration reconciliation is not closed.
- M1 is **not yet marked Completed**. The technical implementation and separate synthetic test layers pass, but the required integrated isolated learner journey is still outstanding.
- M2 remains prepared only and must not start until M1 passes its acceptance gate.
- No live database migration, Auth change, Edge Function deployment, preview deployment, production deployment or branch merge occurred in this execution.


## Authenticated first-test-to-learner QA gate — 2026-12-29

The source-level M5/M6 milestone contracts and disposable SQL acceptance are implemented, but do not count as authenticated hosted-staging acceptance. Required execution remains:
- Admin signs in, authors/reviews a test (maximum 70 questions), publishes it, and confirms persistence after refresh.
- School owner assigns the published test to a specific active learner; confirm assignment survives refresh.
- Assigned learner sees and starts the test; a second learner without assignment cannot see or start it.
- Learner answers, saves, refreshes/resumes, submits once, and sees persisted score/history.
- School owner/instructor sees only permitted learner results; cross-school and unassigned learner requests are denied.
- Record sanitized evidence and exact staging project reference + commit SHA. Do not include credentials, JWTs, private answer keys or customer data.
- Run only on an isolated hosted QA environment after it is provisioned and migration plan approved. No live/pilot changes are authorized by this checklist.

**Status: BLOCKED — isolated hosted staging project/URL and QA identities not yet provisioned.** Code/CI green is not acceptance.
