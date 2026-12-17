# Ekhaya K53 — M0 Risk Closure and M1 Execution Plan

Date: 2026-12-16
Repository: Luxolog/Ekhaya-k53
Working branch: foundation/supabase-central-k53
Baseline commit: 2a8bab7c51a7877296eebb14ad3fc64e4fe9edf4

## Decision

Stop treating M0 as an indefinite gate to all development. Close M0 for **branch-level product development only**, with explicit deferred release blockers. Start M1 — Working Learner POC — on the existing foundation branch.

This is not production sign-off. The missing historical migration and unexecuted PostgreSQL replay remain release blockers. No production migration, remote database write, Auth change, Edge Function deployment, preview deployment or production deployment is authorised by this plan.

## M0 disposition

### Completed / evidenced
- Branch foundation and CI/security scans are green at baseline SHA 2a8bab7c51a7877296eebb14ad3fc64e4fe9edf4.
- 16 pending migration files have source-level review and documented conditions.
- Question option count supports 2–6 sequential options; practice templates enforce 1–70 questions.
- Manual question authoring supports question reference, wording, question image, multiple-choice options, exactly one correct answer, and option-level media.
- Option-media Storage cleanup uses a private transactional DB queue and admin-only RPCs in the branch.
- Database contract acceptance SQL has been prepared and committed.
- A no-cloud-cost local replay script and Supabase local config have been committed.

### Deferred, not waived
1. Historical live-only migration `20261215175029 — restrict_platform_owner_bootstrap` is not recovered. Do not invent a no-op replacement or edit the migration ledger to conceal the mismatch.
2. PostgreSQL/Supabase local replay and database contract SQL have not run because Docker, Supabase CLI and psql are unavailable in the current execution environment.
3. The four material live-vs-branch RPC differences remain production blockers until replayed and reviewed.
4. RLS runtime probes, Storage policy integration tests, invitation lifecycle tests and school-isolation tests remain pending.
5. Supabase Auth leaked-password protection warning remains a release-hardening item; no Auth setting is changed here.

### M0 development exit rule
M1 branch implementation may proceed against the reviewed repository baseline, with synthetic test data and mocks/unit tests where database runtime is unavailable. Do not claim the POC is end-to-end verified until it runs against an isolated test database and passes the acceptance suite. Do not use the live project as a test environment.

## M1 — Working Learner POC

Objective: Prove one complete learner assessment journey using a small, independently verified set of K53 questions.

### Work package 1 — POC content fixture
- Select a small set of questions only where source provenance, permission to use, wording and answer keys are independently verified.
- Never infer correct answers from red markings, illustrations or general model knowledge.
- Record source/provenance, reviewer, review date and approval state for each question.
- If verified content is not available, build a clearly labelled synthetic fixture for engineering tests only; do not publish it as real K53 learning content.
- Include at least one question with an image if an approved image asset and usage permission exist.

### Work package 2 — Assessment preparation
- Create a controlled content version and a practice test template using approved questions.
- Respect the configured question count: any integer from 1 through 70 inclusive; never hard-code exactly three.
- Ensure a template cannot be published with draft/unapproved questions, missing answers, multiple correct answers, invalid option counts or inconsistent category/version links.
- Keep private answer keys server-side only.

### Work package 3 — Learner practice library and access
- Verify the learner sees only released practice assessments for which their account is entitled.
- Ensure learner-facing list/detail responses never contain answer keys or internal review metadata.
- Verify school-specific assignments and platform-wide practice access are distinguished correctly.
- Use synthetic learner identities and isolated fixtures.

### Work package 4 — Assessment player
- Complete question navigation, selected-answer persistence, image rendering and progress indication.
- Show a countdown based on server-issued assessment timing where supported; do not trust a client-only timer for expiry.
- Enforce expiry on the server and reject late submissions.
- Handle refresh/reconnect without creating a second session or losing authoritative state.
- Ensure accessible keyboard and mobile layouts.

### Work package 5 — Secure submission and results
- Submit once using an idempotency/session key.
- Calculate score on the server; never accept client-supplied score or correct-answer flags.
- Ensure answer review is available only after successful submission.
- Verify no answer-key leakage before, during or after an attempt except through permitted post-submission review.
- Prevent duplicate result rows and duplicate entitlement/allowance consumption on retries.
- Show score, correct/incorrect feedback and review state from server-authoritative results.

### Work package 6 — Tests and evidence
Required automated tests:
- Learner access to released assessment; blocked access to draft/unreleased assessment.
- Question count boundaries: 1, 70 accepted; 0, 71 rejected.
- Question/option image rendering without leaking private Storage paths.
- Navigation and answer persistence.
- Timer expiry and late submission rejection.
- Server-side score calculation against known fixture answers.
- Answer-key privacy before submission.
- Post-submission review visibility.
- Duplicate submission returns the original result and consumes allowance once.
- Cross-learner and cross-school access denied.
- Instructor can access only explicitly assigned learners where instructor reporting is in scope.

Required evidence:
- Commit SHA and CI/security run IDs.
- Automated test output and build output.
- Test-environment identity (never secrets).
- Screenshots or short recording of library → assessment → submission → result/review.
- Database query evidence for one result per session and one entitlement debit.
- Defect list and known limitations.

### M1 exit criteria
M1 is VERIFIED only when a synthetic learner completes the full practice journey in an isolated test environment, receives exactly one server-calculated result, cannot access answer keys before submission, and duplicate submission creates no duplicate result or allowance debit.

If isolated DB replay is unavailable, M1 may be marked IMPLEMENTED IN BRANCH, but not VERIFIED IN TEST ENVIRONMENT.

## Execution rules
- Work only on `foundation/supabase-central-k53` unless a separate branch is explicitly requested.
- Prefer small, reviewable commits and focused tests.
- Recheck CI after every implementation batch.
- No new paid infrastructure; no Supabase paid branch.
- Never use live Supabase as a test database.
- No `supabase db push`.
- No production migration, Auth change, Edge Function deployment, preview or production deployment without the user's exact explicit `APPROVE` for that specific action.
- Do not change the product architecture or migrate to Neon.
- Coki Driving School remains the first tenant of shared Ekhaya K53, not a separate product.

## Immediate next actions
1. Recheck current branch SHA and green CI at M0 baseline.
2. Inspect existing learner library, assessment player, session start/submit, scoring and result-review paths.
3. Identify the smallest missing links in the M1 learner journey; do not rebuild working components.
4. Add/repair the journey and regression tests on the branch.
5. Use synthetic fixture data until independently verified K53 content and isolated DB runtime are available.
6. Report M1 as IMPLEMENTED IN BRANCH or BLOCKED with evidence; do not call it verified without isolated database execution.


## Latest execution checkpoint — 16 December 2026

Current branch: `foundation/supabase-central-k53`
Latest implementation/test commit: `f3ad09e4e7371d4ff02216ecf8e3a29c85af4f66`

### Evidence now completed
- Disposable PostgreSQL 15 migration replay and database contract suite pass.
- Synthetic M1 SQL runtime suite passes, including answer-draft consistency, server scoring, idempotent submission, expiry, learner isolation, school isolation and instructor assignment RLS.
- Isolated Chromium learner journey passes: sign-in, school workspace, practice library, timed assessment, answer save, browser refresh recovery, submission and post-submit review.
- K53 CI run `49768758154`: success.
- Ekhaya Security Scanning run `49768758138`: success.
- Browser screenshot artifact: https://github.com/Luxolog/Ekhaya-k53/actions/runs/49768758154/artifacts/16983968631

### M1 status decision
**IMPLEMENTED IN BRANCH — SYNTHETIC TESTS PASS — NOT YET VERIFIED END TO END.**

The browser test currently mocks Supabase Auth/REST, while the PostgreSQL suite separately exercises the actual SQL migrations and functions. The browser and database layers are not yet connected in one isolated browser-to-PostgREST-to-PostgreSQL journey. Do not mark M1 Completed on the basis of the two separate test layers.

### Next execution
1. Connect the Chromium learner journey to disposable PostgREST backed by the same disposable PostgreSQL database and a synthetic signed learner JWT.
2. Add a concurrent start/resume race test.
3. Reconcile the live-only `20261215175029 — restrict_platform_owner_bootstrap` migration before any live migration operation.
4. Keep authentic K53 content and answer-key approval separate from synthetic engineering fixtures.

M2 remains prepared only and must not begin until the integrated M1 acceptance gate passes. No live Supabase writes, migration pushes, Auth changes, Edge Function deployments, previews, production deployments or merges occurred.


## Execution checkpoint — 17 December 2026 (audit and M1 gate closeout)

Repository audit:
- Canonical repository: `Luxolog/Ekhaya-k53`.
- Continue only on `foundation/supabase-central-k53`; audited head before this checkpoint: `723b64098c151a77a76567d03315f72d192fecdc`.
- `main` remains at `d1bb310449b7063dde846485c804e4f0384169a8`; feature branch `feature/coki-admin-learner-access` remains separate at `8f94f3fa90f064ea210ad0102f5cb2c91bc83580`. No open PRs. No merge performed.
- Latest K53 CI run `49821943354` and Ekhaya Security Scanning run `49821943568` both completed successfully at branch head `723b64098c151a77a76567d03315f72d192fecdc`.
- CI evidence includes migration replay and PostgreSQL contracts, seeded synthetic learner, disposable PostgREST, Chromium browser journey against the same PostgreSQL database, concurrent start/resume session identity, and SQL verification of exactly one result and entitlement debit. Browser journey includes login, school workspace, practice library, timed assessment, answer save, refresh recovery, submit and review. No live Supabase was used.
- The latest commit only relaxed the browser start-call assertion to accept a pre-created concurrent session or one browser start while still prohibiting duplicate session creation; it did not add a product feature.

### M1 gate decision
**M1 — WORKING LEARNER POC: VERIFIED IN ISOLATED SYNTHETIC TEST ENVIRONMENT.**
The previously outstanding browser-to-PostgREST-to-PostgreSQL acceptance connection is now in CI and passed. Synthetic acceptance proves the journey and database behavior only; it does not certify real learner accounts, official question content, live Supabase, or pilot release readiness.

### Outstanding work — ordered, no duplicate feature work
1. **M0 live migration-history reconciliation remains a release blocker.** Recover authoritative SQL/effects for live-only `20261215175029 restrict_platform_owner_bootstrap`; effect-review all baseline migrations and the `k53_policy_hardening` / `k53_rls_policy_lint_cleanup` alias; produce a reviewed migration ledger mapping. Do not run `supabase db push`, apply migrations, or edit live migration history to hide the mismatch.
2. **Existing live school/membership role-escalation hardening remains pending.** Review the already-prepared `20261216181000_k53_school_membership_role_hardening.sql` and related instructor assignment scope migration against live policies; execution requires explicit approval.
3. **Official K53 content remains unverified.** Keep synthetic questions test-only; require source provenance, reuse permission and human-reviewed answer keys before any learning-content publication.
4. **Real-account pilot acceptance remains pending.** Once migrations/configuration are approved and content is verified, run the existing role-based matrix; do not invent or duplicate new test features.

M2/product expansion remains deferred until its defined dependency and release gates are cleared. No live database writes, migration pushes, Auth changes, Edge Function deployments, preview/production deployments, DNS changes or branch merges were made during this audit.
