# K53 Five-Milestone Execution — Initial Audit

Audit date: 2026-12-15
Repository: `Luxolog/Ekhaya-k53`
Branch: `foundation/supabase-central-k53`
Latest development branch head at report update: `3a1f837cb9152a5d87487c816692a83ab0362541`
Supabase project: `uokpkonbobxsmhfkdxug`

## Verified baseline

- Supabase project is `ACTIVE_HEALTHY`.
- Latest GitHub K53 CI passed: 24/24 Node tests, Vite production build and Deno type-check of all six Edge Functions.
- Latest GitHub security scanning passed for branch head `3a1f837cb9152a5d87487c816692a83ab0362541`.
- The connected project currently records 16 applied migrations.
- The development branch now contains 28 migration files.
- The connected project currently exposes one active Edge Function: `k53-ai-draft-question`.
- The database currently has two schools, two school memberships, one content version, three categories, one question, four question options, zero test templates, zero sessions and zero submissions.
- The private answer-key table has RLS enabled and is not exposed in the public table listing.
- All listed public K53 tables have RLS enabled.

## Migration reconciliation — open issue

The 28 repository migration files comprise 15 foundation/content migrations and 13 additional school/assessment/security hardening migrations. The database history reports 16 applied migrations. The database history includes a separately named `restrict_platform_owner_bootstrap` migration, while the repository's foundation migration filenames do not provide a one-to-one filename/name match for every recorded migration (including `k53_rls_policy_lint_cleanup` versus `k53_policy_hardening`).

Do not infer that the repository and database histories are reconciled from counts alone. Before any migration execution, compare the SQL effects and schema state for every baseline migration, identify the extra historical migration, and prepare an explicit reconciliation map. No migration was applied during this audit.

The eleven repository feature/security migrations not represented in the database's 16-entry migration history are:

1. `20261216090000_k53_school_white_label.sql`
2. `20261216093000_k53_school_test_assignments.sql`
3. `20261216110000_k53_instructor_learner_assignments.sql`
4. `20261216130000_k53_school_email_identity.sql`
5. `20261216150000_k53_school_invitations.sql`
6. `20261216153000_k53_atomic_invitation_acceptance.sql`
7. `20261216160000_k53_test_template_release_hardening.sql`
8. `20261216170000_k53_invitation_rpc_search_path.sql`
9. `20261216180000_k53_imported_question_drafts.sql`
10. `20261216181000_k53_school_membership_role_hardening.sql`
11. `20261216182000_k53_admin_update_question_answer_key_upsert.sql`
12. `20261216183000_k53_instructor_assessment_scope_hardening.sql`
13. `20261216184000_k53_variable_question_option_counts.sql`

These remain prepared in GitHub only. Their associated school tables/functions are not yet present in the live schema. One separately recorded database migration (`restrict_platform_owner_bootstrap`) has no standalone same-named file in the current repository; reconcile its effects against `20261215191000_k53_policy_hardening.sql` before any migration application.



## Development work completed in this execution

- Fixed the school email sender trigger migration's invalid dollar quoting and qualified `extensions.gen_random_bytes` under its empty search path.
- Fixed malformed request/response JSON handling in the school test-email Edge Function.
- Replaced wildcard CORS in the PDF import Edge Function with the shared exact-origin allowlist.
- Retrieved the currently deployed AI draft Edge Function source, added it to the repository, and hardened the branch source to use the shared origin allowlist. The deployed function remains unchanged.
- Added Deno type-checking for all six repository Edge Functions to CI.
- Added self-service pending school registration, pending-activation messaging, school-owner branding/contact settings, and gated invitations/test assignments until school activation.
- Added PDF import batch-unique question references, source filename/page/answer-confidence/review-flag provenance, and a draft-import RPC that permits unknown answers without auto-approval.
- Added an answer-key upsert migration so an administrator can later set a verified answer while editing an imported draft.
- Added a school membership/activation hardening migration: direct school status/ownership changes are removed from ordinary authenticated UPDATE privileges, school status changes use a platform-admin-only RPC, and managers cannot promote themselves or others to school_owner.
- Prepared the role-based pilot test matrix and release configuration checklist.

These are branch changes only. The pending migrations and functions have not been applied or deployed.

## RPC contract audit

The 12 currently deployed public K53 RPCs were compared with frontend call names and argument names. The existing live calls for question authoring/editing/review, content publishing, test-template create/publish, learner test start/submit/review and duplicate detection match their live function signatures.

The development branch adds RPC contracts that are intentionally not available in the live schema until their migrations are approved and applied:
- `k53_get_school_branding_by_domain(text)`
- `k53_join_school_by_domain(text)`
- `k53_start_school_test_session(uuid,uuid)`
- `k53_admin_create_imported_question_draft(uuid,uuid,text,text,text,text,jsonb,text)`
- `k53_admin_set_school_status(uuid,text)`

The branch also replaces `k53_admin_update_question(uuid,text,text,text,jsonb)` with an answer-key upsert so reviewers can complete imported drafts whose source answer was ambiguous. The frontend must not be released ahead of the matching migrations.

**Migration ledger release blocker:** the live history has 16 versions beginning at `20261215174942`; the repository's 15 baseline SQL files use different versions beginning at `20261215190000`. A separate live entry `20261215175029 restrict_platform_owner_bootstrap` has no matching file. A standard migration push would treat the differently-versioned baseline files as pending and could attempt to reapply the foundation. Do not run `supabase db push` until a reviewed baseline reconciliation plan maps the exact applied SQL effects to repository migration versions. No automatic rename or fake no-op migration has been made.

## Security findings

Supabase issue inspection reports:
- One warning: leaked-password protection is disabled.
- Twelve warnings for authenticated execution of SECURITY DEFINER functions. Database inspection confirms the listed functions have an empty search_path and EXECUTE for authenticated users; the project design uses internal platform-admin checks for privileged operations and learner/session ownership checks for learner operations. These warnings require documented per-function authorization review, not blanket revocation.
- The existing live school policies still permit instructor-role access through broad school-role predicates in several directories/results policies. The branch migration `20261216110000_k53_instructor_learner_assignments.sql` is intended to narrow that access to explicitly assigned learners, but is not applied.
- The live `authenticated` role currently has broad UPDATE column privileges on `schools` and `school_memberships`. The existing RLS policies allow school managers to update school status and membership roles. A school owner may therefore be able to self-activate a pending school or promote a membership through direct API calls. The branch migration `20261216181000_k53_school_membership_role_hardening.sql` removes those broad privileges, restricts membership role changes and moves school activation to a platform-admin-only RPC. This is a release-blocking live security finding until that migration is reviewed and applied.

## Milestone status

| Milestone | Status | Evidence / blocker |
|---|---|---|
| 1. Database and security | In progress / release blocked | Schema, RPCs, policies and advisors inspected; found live school status/role escalation permissions. Corrective migration is prepared but not applied. Migration-history reconciliation remains. |
| 2. School onboarding | In progress / blocked for live verification | Added self-service pending school registration and owner access to branding/contact settings. Invitation, branding, assignment and email migrations/functions are not released. |
| 3. Content and assessments | In progress | Added batch-unique PDF import references, persisted source page/answer confidence/review flags, a draft-import RPC that permits an unknown answer key without auto-approval, and an answer-key upsert migration so reviewers can add a verified key to imported drafts. Live question bank still contains only one placeholder question and no test templates. |
| 4. End-to-end testing | Blocked | No verified published K53 content/test template; school workflows are not released. |
| 5. Pilot preparation | Blocked | Depends on milestones 1–4 and approved release actions. |

## Required external configuration

- `OPENAI_API_KEY` is required for AI-assisted question drafting/import; configuration has not been verified.
- `K53_ALLOWED_ORIGINS` must be configured for the exact approved frontend origins before browser calls to the Edge Functions will work. The existing deployed `k53-ai-draft-question` still uses wildcard CORS; the development source now uses the shared allowlist, but deployment is not authorised.
- `RESEND_API_KEY` is required for school email sending; configuration has not been verified.
- School-specific DNS records and approved application origins must be configured before domain/email verification can be tested.
- Leaked-password protection should be enabled in Supabase Auth settings after owner review.

## Guardrails observed

No migrations were applied. No Edge Functions were deployed. No preview or production deployment was made. No school was activated. No production branch merge was made. The currently deployed `k53-ai-draft-question` function was inspected and its source was added to the development repository with the shared CORS allowlist; the deployed version remains unchanged.

## Next execution actions

1. Reconcile migration history and verify every baseline migration's actual effects.
2. Audit every SECURITY DEFINER function body and all school-related RLS policies.
3. Verify all frontend RPC calls against database signatures.
4. Fix any confirmed issues on this development branch and add regression tests.
5. Continue school onboarding and assessment workflow verification with controlled test data.


## Follow-up audit — 2026-12-15

The migration-history analysis is now recorded in `docs/MIGRATION_HISTORY_RECONCILIATION.md`. The repository has 28 migration files: 15 foundation-era files and 13 later school/security/assessment files. The live database still reports 16 applied migration records. Fifteen foundation files map by migration name or a likely policy-hardening alias; the additional live-only record `restrict_platform_owner_bootstrap` has no matching repository SQL file. The alias and live-only migration require further effect-level verification. No migration ledger repair or migration execution has been performed.

A further RLS gap was found in the existing instructor-assignment work: instructors could still read all school test sessions and answer rows through the original policies even though profile and submission visibility had been narrowed. Added development migration `20261216183000_k53_instructor_assessment_scope_hardening.sql` to restrict both assessment paths to explicitly assigned learners while retaining learner self-access, school-manager access and platform-admin access. Added a regression test to `tests/k53-release-contract.test.js`.

Latest development commits:
- `e1574d154f5c0f23e88295ed6f7b1597b25bb066` — instructor assessment RLS migration.
- `7164d16e25d3382ea587a25e47efc386e58144e7` — instructor assessment isolation regression test.
- `eed54ba501c719f7bb5f52e53198da4c13f94057` — migration-history reconciliation report.

GitHub CI and security scanning both passed for the instructor-assessment isolation change at `7164d16e25d3382ea587a25e47efc386e58144e7`. The subsequent documentation-only commit still requires its own workflow result.

The connected Supabase database remains unchanged. The new RLS migration is prepared in GitHub only and has not been applied. The 12 later migrations remain pending. No Edge Function, preview, or production deployment has been performed.


## Content-management follow-up — 2026-12-15

The CSV importer has been hardened so an omitted answer key is no longer treated as an import error. It now accepts the required question/reference and four option fields, allows optional explanation/correct answer/source reference/source page, and saves rows through `k53_admin_create_imported_question_draft`. Missing answer keys remain null and are explicitly flagged for review. The corresponding database migration is still pending, so this is branch implementation only.

Regression coverage was added to ensure the importer does not infer an answer and preserves source provenance. GitHub CI and security scanning passed for commit `f65910701aaaff63cc056b18363f362238e79ffb`.

A content-source audit is recorded in `docs/K53_CONTENT_SOURCE_AUDIT.md`. It identified a 30-page candidate question paper attributed in its metadata to IMSOR's Drivers Training Academy and two overlapping plain-text extracts. The source pages inspected show red-highlighted answer choices and embedded road-sign illustrations, but no licence or written permission to reproduce the third-party material was found. No questions were imported. Obtain reuse permission or an authorised K53 source before creating the publishable content pack. The PDF import function is not deployed in the connected project; only `k53-ai-draft-question` is currently active.

Current development work remains limited to the feature branch. The connected Supabase database has not been changed, and no migration, Edge Function, preview or production deployment has been performed.


## Security and importer audit follow-up — 2026-12-15

The Supabase Security/Performance/Health issue report is recorded in `docs/SUPABASE_SECURITY_ADVISOR_REVIEW.md`. Current findings:
- No critical advisor findings were returned.
- Leaked-password protection is disabled and remains an external Auth configuration item.
- Twelve authenticated SECURITY DEFINER RPC warnings were reviewed. Their function definitions pin an explicit search path; `anon` cannot execute them; administrative RPCs perform platform-admin checks and learner RPCs check authentication/session ownership. These are deliberate authenticated RPCs, not blanket-revocation candidates.
- The private answer-key table has RLS enabled and no direct policies by design.
- Eighteen unused-index notices are informational and should be reassessed after representative pilot traffic, not blindly removed.

The Content Manager had two duplicate “Recent CSV imports” panels. Removed the duplicate and retained the richer panel with failed-row CSV export. Regression coverage confirms only one import-history panel is rendered.

The PDF import Edge Function source was reviewed. It instructs extraction to use red-highlight markings only, never solve questions from model knowledge, and leave unclear answer keys null. A regression test now guards this behavior. The function remains undeployed; the live project still has only `k53-ai-draft-question` active.

Latest relevant commits:
- `5dd6a9d653574301d0412ce9a0a8767eb0abfa96` — remove duplicate CSV import history panel; CI passed.
- `e787c41dbb30444be79c8a83c661c3b5a2ccde50` — regression test for the single import-history panel; CI and security scan passed.
- `31c57a978d469749f91949a683e3db640e5d0a0a` — Supabase advisor review documentation.
- `908839489a22c508c05cc85cc593067ef7d9f466` — PDF import answer-key safety regression test; workflow result pending at time of this update.

Milestones remain:
- Milestone 1: In progress / release blocked by live school role privileges and migration-ledger reconciliation.
- Milestone 2: Development implementation in progress; live school invitation/branding/email flows blocked pending migrations, function configuration and approved release.
- Milestone 3: Import tooling improved; verified content pack blocked pending reuse permission or an authorised source and human answer review.
- Milestone 4: Blocked until approved migrations/functions and verified content are available.
- Milestone 5: Blocked by milestones 1–4.

No live Supabase data, migration ledger, Auth settings, Edge Functions, preview deployment or production deployment was changed.


## Variable K53 option-count correction — 2026-12-15

The candidate source paper inspected for the content audit uses three answer options (A–C). Earlier development migrations and UI gates incorrectly required exactly four in editing, import and assessment publishing. This has been corrected in the new development migration `20261216184000_k53_variable_question_option_counts.sql`:

- Questions may contain 2–6 sequential options (A–F).
- Exactly one correct answer is required for approval and publication.
- An imported draft may have no answer key until a reviewer verifies it.
- The question editor now starts with three options and allows adding/removing options within the supported range.
- CSV and PDF import validation now accepts 2–6 options and preserves supplied option labels.
- Test-template creation and publication validate variable option counts at the database boundary.

The migration supersedes earlier fixed-four-option functions; no historical migration was edited. The new migration is prepared only and has not been applied to Supabase.

The initial CI run for the intermediate PDF-only commit `6f66f73c79f04c918baa38fc831cf91c10d99b43` failed because two tests still asserted the old fixed-four-option contract. The tests were updated. The latest code-bearing commit `882e29f618347aeab7c9b2de3531a53c99efd33a` passed 33/33 Node tests, the Vite production build, Deno type-checking of Edge Functions, and GitHub security scanning. Subsequent commits in this workstream are documentation-only.

The repository now contains 28 migration files (15 baseline + 13 pending). No live migrations, Edge Functions or deployments were performed.


## School invitation email implementation — 2026-12-15

The development Edge Function `k53-school-invitations` now optionally sends invitation emails through Resend after creating the single-use, hashed-token invitation. It uses `RESEND_API_KEY` and optional `K53_PLATFORM_FROM_EMAIL` (default sender `support@ekhayatech.co.za`). The invitation URL is still returned to the school manager; if the provider key is absent or the sender is rejected, the invitation remains valid and the UI offers the secure manual-share fallback.

The school invitation UI now displays the backend delivery result instead of always claiming that email is unavailable. README and the pilot release checklist were updated.

Commits:
- `c5163950f652491eb71e9eb17fff1dc575be973d` — optional Resend invitation delivery.
- `582c8046db810cf0b984b46500e284884bf8a489` — display delivery result in the UI.
- `8176e69c76f245a2992433f5a747357618a016ab` — correct invitation email HTML quoting.
- `882e29f618347aeab7c9b2de3531a53c99efd33a` — regression assertion correction; both CI and security workflows passed.

The connected Supabase project still has only `k53-ai-draft-question` deployed. `k53-school-invitations` remains branch-only; `RESEND_API_KEY`, `K53_PLATFORM_FROM_EMAIL`, and the exact `K53_ALLOWED_ORIGINS` configuration have not been verified in the live project. No invitation emails have been sent and no Edge Function was deployed.


## 2026-12-16 — M0 follow-up: K53 function grants and migration alias

- Latest branch HEAD checked: `6f4c743d570cf8453ff867f6d7cded5752208761`.
- Push-triggered K53 CI run `49735785726`: completed successfully.
- Push-triggered Ekhaya Security Scanning run `49735785691`: completed successfully.
- Read-only live function inventory confirms no inspected K53 SECURITY DEFINER function grants EXECUTE to anon. Application-facing admin RPCs require authenticated platform-admin context; learner RPCs enforce authenticated session ownership. The private auth helpers are user-scoped and use an empty search_path. Full per-function source-migration equivalence remains to be completed.
- Effect-level alias verified: live ledger `k53_rls_policy_lint_cleanup` corresponds to the split admin write policies and postgres-only `rls_auto_enable()` ACL authored by `20261215191000_k53_policy_hardening.sql`. Not byte-verified.
- Live-only `restrict_platform_owner_bootstrap` still has no matching repository migration source; authoritative recovery remains required.
- M0 remains blocked. The two school/instructor hardening migrations remain pending. No live database, Auth, function or deployment changes were made.


## 2026-12-17 — M1 integrated acceptance and outstanding-work audit

- Integrated isolated learner journey is now verified: Chromium → disposable PostgREST → disposable PostgreSQL, with synthetic learner JWT. CI validates saved answer drafts, refresh recovery, server-side scoring/submission, expiry, learner/school isolation, concurrent session start/resume and exactly-once result/entitlement accounting.
- Latest checkpoint commit: `b12e2ab655e28bf606d4b1e47e703bfd77983c86`. K53 CI `49979891803` and Ekhaya Security Scanning `49979891743`: **success** at this commit.
- M1 decision updated: **VERIFIED IN ISOLATED SYNTHETIC TEST ENVIRONMENT**. This is not live-account, official-content or production/pilot release approval.
- Source review of pending school membership hardening `20261216181000`: school status/ownership are platform-controlled; authenticated school managers receive column-limited profile updates; membership role/status updates cannot self-promote or assign `school_owner`; status RPC requires authenticated platform-admin check and pins empty search_path.
- Source review of instructor assessment scope hardening `20261216183000`: instructors see only explicitly assigned learner sessions/answers; learner self-access and authorized school/platform administration remain.
- These two migrations are branch-only. CI migration replay and RLS runtime contracts exercise checked-in code, but no live migration was applied. Production role grants/policies and migration ledger still require approved reconciliation.
- Current next work is **M0 live-history and release reconciliation**, not M2 features: recover authoritative SQL/effect for live-only `20261215175029 restrict_platform_owner_bootstrap`; finish source-to-live ledger/effect mapping; prepare the exact reviewed migration and security acceptance package for user approval.
- Authentic K53 content remains blocked pending provenance/reuse rights and human answer-key verification. Real-account school/learner acceptance remains a later release gate.
- No live database writes, migration pushes, Auth changes, Edge Function deployments, previews, production deployments, DNS changes or merges were performed.
