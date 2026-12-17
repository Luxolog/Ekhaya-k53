# K53 Migration History Reconciliation

Audit date: 2026-12-16  
Repository: `Luxolog/Ekhaya-k53`  
Branch: `foundation/supabase-central-k53`  
Supabase project: `uokpkonbobxsmhfkdxug` (Ekhaya Central Platform)

## Executive result

- Supabase reports 16 applied migration records.
- The repository currently contains 29 migration files: 15 foundation-era files and 14 later school/security/assessment files.
- The 15 repository foundation-era migrations have corresponding live migration records by name or a documented likely name alias.
- One additional live record, `restrict_platform_owner_bootstrap`, has no same-named repository migration file.
- The live migration versions differ from the repository filenames. A normal `supabase db push` would therefore risk treating already-installed foundation SQL as pending.
- **No migration was applied, repaired, renamed, or marked applied during this audit. Do not run `supabase db push` until the baseline has been independently reconciled.**

## Foundation migration mapping

| Repository migration file | Live version | Live migration name | Assessment |
|---|---:|---|---|
| `20261215190000_k53_platform_foundation.sql` | `20261215174942` | `k53_platform_foundation` | Name match; version differs |
| `20261215191000_k53_policy_hardening.sql` | `20261215175005` | `k53_rls_policy_lint_cleanup` | Likely alias; current policy names/effects align with repository intent, but original applied SQL is not available for byte-level comparison |
| — | `20261215175029` | `restrict_platform_owner_bootstrap` | Live-only record; no matching repository file |
| `20261215192000_protect_k53_answer_keys.sql` | `20261215175051` | `protect_k53_answer_keys` | Name match; version differs |
| `20261215200000_k53_test_session_rpc.sql` | `20261215175412` | `k53_test_session_rpc` | Name match; version differs |
| `20261215203000_k53_content_authoring_rpcs.sql` | `20261215175528` | `k53_content_authoring_rpcs` | Name match; version differs |
| `20261215204500_k53_completed_test_review.sql` | `20261215175640` | `k53_completed_test_review` | Name match; version differs |
| `20261215210000_k53_admin_content_grants.sql` | `20261215175749` | `k53_admin_content_grants` | Name match; version differs |
| `20261215211000_k53_test_template_admin.sql` | `20261215175807` | `k53_test_template_admin` | Name match; version differs |
| `20261215220000_k53_question_media_captions.sql` | `20261215180257` | `k53_question_media_captions` | Name match; version differs |
| `20261215230000_k53_admin_question_editing.sql` | `20261215182110` | `k53_admin_question_editing` | Name match; version differs |
| `20261215231000_k53_admin_question_answer_key_read.sql` | `20261215182114` | `k53_admin_question_answer_key_read` | Name match; version differs |
| `20261215232000_k53_question_import_history.sql` | `20261215182119` | `k53_question_import_history` | Name match; version differs |
| `20261215234000_k53_question_quality_gates.sql` | `20261215182123` | `k53_question_quality_gates` | Name match; version differs |
| `20261215235000_k53_submission_answer_integrity.sql` | `20261215184016` | `k53_submission_answer_integrity` | Name match; version differs |
| `20261215235500_k53_foreign_key_indexes.sql` | `20261215184240` | `k53_foreign_key_indexes` | Name match; version differs |

## Evidence inspected

1. Supabase migration history was read directly and contains the 16 records listed above.
2. Current public RLS policies were inspected. The live policy set includes the split admin policies present in `20261215191000_k53_policy_hardening.sql`; this supports, but does not prove byte-for-byte, the likely alias to `k53_rls_policy_lint_cleanup`.
3. `public.platform_user_roles` has RLS enabled. The live grants inspected show no authenticated INSERT, UPDATE, or DELETE privileges on this table; this is consistent with a bootstrap-hardening effect. The original `restrict_platform_owner_bootstrap` SQL is not present in the repository, so its exact original implementation remains unverified.
4. The 2026-12-16 read-only recheck found 2 schools, 2 school memberships, 1 content version, 3 categories, 1 question, 4 options, 0 test templates, 0 test sessions and 0 submissions. The database still has no usable assessment dataset for an end-to-end POC.

## Later migrations not yet installed

The following 14 files exist only in the development branch and are not represented in the live migration ledger:

- `20261216090000_k53_school_white_label.sql`
- `20261216093000_k53_school_test_assignments.sql`
- `20261216110000_k53_instructor_learner_assignments.sql`
- `20261216130000_k53_school_email_identity.sql`
- `20261216150000_k53_school_invitations.sql`
- `20261216153000_k53_atomic_invitation_acceptance.sql`
- `20261216160000_k53_test_template_release_hardening.sql`
- `20261216170000_k53_invitation_rpc_search_path.sql`
- `20261216180000_k53_imported_question_drafts.sql`
- `20261216181000_k53_school_membership_role_hardening.sql`
- `20261216182000_k53_admin_update_question_answer_key_upsert.sql`
- `20261216183000_k53_instructor_assessment_scope_hardening.sql`
- `20261216184000_k53_variable_question_option_counts.sql`
- `20261216185000_k53_option_level_question_media.sql`

## 2026-12-16 recheck

- Repository branch HEAD: `dd57f99c1c3d57dee90519500f7ba96e8f533022`.
- Repository migration files: 29.
- Live migration records: 16.
- Pending branch migrations: 14, including the latest option-level question-media migration.
- Live-only migration record: `restrict_platform_owner_bootstrap` remains without a same-named source migration.
- Latest branch CI run `49732257450` and security scan `49732257525` both completed successfully on the HEAD commit.
- Security advisor still reports: leaked-password protection disabled; 12 authenticated-executable SECURITY DEFINER functions (reviewed allowlist, not to blanket revoke); private answer-key table with RLS and no policies (intentional mediated access).
- Current security blocker remains broad UPDATE privileges on school and membership records pending hardening migration review/application.

## Required safe resolution

1. Preserve the current live migration ledger unchanged.
2. Retrieve or reconstruct the original SQL/effect for the live-only `restrict_platform_owner_bootstrap` record from an authoritative backup or deployment artifact. Do not replace it with a guessed no-op.
3. Compare each of the 15 foundation SQL files against live schema objects, function definitions, grants, RLS policies, indexes, triggers and constraints. Record a per-file evidence checklist.
4. Confirm the alias mapping for `k53_policy_hardening` versus `k53_rls_policy_lint_cleanup` by comparing all effects, not only policy names.
5. Only after review, prepare a migration-ledger repair plan that records the existing live versions as applied without executing the foundation SQL again. Review that plan separately before any ledger mutation.
6. Review all 14 pending migrations in dependency order. Obtain explicit approval before applying any migration.

## Guardrails

- No SQL migration was applied.
- No migration history was modified.
- No Edge Function was deployed.
- No preview or production deployment was made.
- This document is an audit record, not authorization to mutate the live database.


## 2026-12-16 follow-up: live policy effects verified

A further read-only inspection queried the live policy catalogue and SECURITY DEFINER function definitions directly.

### School and membership policy gap confirmed

The live policy definitions still show:

- `school_memberships_update_manager`: `USING (private.can_manage_school(school_id) OR private.is_platform_admin())` and the same broad predicate in `WITH CHECK`. It does not include the branch migration's explicit prohibition on self-updating membership or changing an owner role.
- `schools_update_manager`: still allows school managers or platform administrators at the row-policy level. The intended branch migration narrows authenticated column-level UPDATE privileges and moves school status changes to a platform-admin-only RPC.

The branch migration `20261216181000_k53_school_membership_role_hardening.sql` is therefore a genuine pending security fix, not an already-present live effect. Its SQL revokes table-wide UPDATE, grants only named profile columns on schools and role/status columns on memberships, adds a platform-admin-only school-status RPC, and narrows membership update policy checks.

### Instructor assessment scope gap confirmed

The live `sessions_select_learner_school_or_admin` and `answers_select_learner_school_or_admin` policies still use `private.has_school_role(... instructor ...)`, which grants instructor visibility at school scope. The branch migration `20261216183000_k53_instructor_assessment_scope_hardening.sql` replaces that instructor branch with an explicit lookup in `public.school_instructor_learners` matching school, learner and instructor. This is also a genuine pending security fix.

### SECURITY DEFINER review

The current security advisor reports 12 authenticated-executable SECURITY DEFINER functions. The inspected function definitions include explicit `auth.uid()` and `private.is_platform_admin()` checks for administrative content operations; learner-facing test RPCs enforce session ownership and submission constraints. Keep these as an individually reviewed allowlist. Do not blanket-revoke authenticated execution: the learner RPCs are part of the application contract. Continue checking every function body, grants to anon/public, and any functions without the expected role/ownership guard.

### Auth and answer-key findings

- Leaked-password protection remains disabled (WARN); this is an Auth configuration change requiring owner review, not a migration to apply silently.
- `private.question_answer_keys` remains RLS-enabled with no direct policies. This is intentional mediated access; do not add a broad authenticated SELECT policy to silence the informational advisor.

### CI evidence

A push-triggered workflow lookup for commit `3b48a5ac6403cfb88fb71ea8a2d2dab2780c35fe` returned successful runs for K53 CI (run `49735108375`) and Ekhaya Security Scanning (run `49735108379`). This statement applies only to that exact commit; it does not imply that later commits have passed.

### Updated disposition

M0 remains blocked pending authoritative reconstruction of the live-only `restrict_platform_owner_bootstrap` migration and full foundation-effect comparison. The two school/instructor security migrations are confirmed outstanding. No database DDL, migration-ledger change, Auth configuration change, import, Edge Function deployment or application deployment was performed in this follow-up.


## 2026-12-16 follow-up: foundation object comparison

A further read-only catalogue comparison inspected the live foundation tables, columns, constraints, indexes and triggers against the repository foundation migration definitions.

### Confirmed matching effects

- The expected core tables are present, including profiles, platform roles, schools, school memberships, content versions/categories, questions/options/media, test templates/template questions, learner entitlements, sessions, answers, submissions, usage events and platform audit events.
- The private answer-key table exists with a composite primary key and a composite foreign key to question options.
- The inspected core columns, defaults, nullability, primary/unique/check/foreign-key constraints align with the corresponding foundation definitions for the objects inspected.
- The foundation indexes queried are present, including the original session/learner/question indexes and the later foreign-key index set. The additional FK index migration's named indexes are present in the live catalogue.
- Both expected triggers are present: `auth.users.on_auth_user_created_k53` and `public.schools.on_k53_school_created`.
- `question_media.caption` is present, consistent with the question-media captions migration.
- `k53_question_import_batches` and its imported-by index are present, consistent with question-import history and the FK index migration.

### Remaining limits / exceptions

This is a catalogue/effect comparison, not proof that the original applied SQL bytes equal repository SQL. The live-only `restrict_platform_owner_bootstrap` migration remains unrecovered. The policy-hardening alias is not byte-verified, and the 12 SECURITY DEFINER function bodies and grants still require a complete per-function comparison against their source migrations. Some schema effects can be overwritten by later migrations, so migration attribution must not be inferred solely from current object shape.

### Revised foundation disposition

The structural baseline for the principal tables, constraints, indexes and auth/school triggers is substantially corroborated. The foundation baseline is not yet safe to mark fully reconciled because of the unrecovered live-only bootstrap migration, unresolved policy-hardening alias, and incomplete function/grant comparison. Preserve the ledger and do not run a blanket migration push.


## 2026-12-16 follow-up: function/grant and migration-alias verification

A further read-only review inspected the live SECURITY DEFINER function inventory, effective execution privileges, relevant function bodies, and the seven content-management policy sets.

### Function/grant results

- The live K53-specific SECURITY DEFINER inventory includes the three private authorization helpers, the content-authoring/review/publish/import RPCs, learner test-session/submission/review RPCs, and auth/school trigger functions.
- No inspected K53 function grants EXECUTE to `anon`; all application-facing K53 RPCs in the inspected inventory grant EXECUTE to `authenticated`, while trigger functions are not executable by anon/authenticated callers.
- Application-facing admin RPCs inspected enforce an authenticated user and `private.is_platform_admin()`. Learner-facing session/submission/review functions enforce `auth.uid()` and learner session ownership where relevant. Private helpers use an empty search_path; the K53 SECURITY DEFINER functions inspected also use an empty search_path.
- The three private helpers (`can_manage_school`, `has_school_role`, `is_platform_admin`) are SECURITY DEFINER and executable by authenticated users, but return predicates scoped to `auth.uid()`; this is intentional helper behavior, not an admin RPC bypass.
- This is a live inventory/grant and targeted body review. It is not yet a byte-for-byte comparison of every live function body with every source migration; the reconciliation remains incomplete.

### Policy-hardening alias: effect-level match

The live migration ledger records `k53_rls_policy_lint_cleanup` (version `20261215175005`) and has no `k53_policy_hardening` record. The repository source `20261215191000_k53_policy_hardening.sql` drops the old broad admin-manage policies and creates separate admin INSERT/UPDATE/DELETE policies across content categories, content versions, questions, question options, question media, test templates and test-template questions; it also revokes direct execution of `public.rls_auto_enable()` from public, anon and authenticated.

The live catalogue now shows the corresponding split admin policies on all seven tables, with platform-admin checks on writes. The live function ACL for `rls_auto_enable()` is postgres-only, with no anon/authenticated execution. Therefore the ledger entry `k53_rls_policy_lint_cleanup` is corroborated as an effect-level alias for the repository policy-hardening migration. This does not prove the original SQL bytes or exact execution sequence were identical; preserve the alias mapping as effect-verified, not byte-verified.

### Updated M0 disposition

The policy-hardening alias is no longer an open effect-level mismatch. The live-only `restrict_platform_owner_bootstrap` source/effect still requires authoritative recovery, and the full per-function source comparison and migration-ledger repair plan remain outstanding. The 14 later branch migrations remain pending review; school membership and instructor-assessment hardening are confirmed security fixes not yet applied. No database changes, ledger changes, Auth changes, imports, function deployments or application deployments were made.


## 2026-12-16 follow-up: M0 branch verification after practice-test range correction

- Branch HEAD: `a51952351017d9cb0e20bc18f346284e9bd9b2fd`.
- K53 CI run `49739740488` completed successfully. The Edge Functions type-check and build/test jobs both passed.
- Ekhaya Security Scanning run `49739740322` completed successfully.
- The branch now includes `20261216190000_k53_test_template_question_count_range.sql`, which replaces the exact-70 test-template create/publish gates with a 1–70 inclusive range. It preserves administrator authorization, duplicate rejection, approved question checks, category/version matching, 2–6 sequential options, and one verified answer key.
- The question-authoring image selector is now a checkbox; selecting it retains the existing immediate post-save image attachment panel.
- The migration is committed to the branch only. It has not been applied to Supabase.
- Live migration ledger recheck still reports 16 records. The new range migration and the existing later branch migrations remain unapplied.
- Live security advisor still reports leaked-password protection disabled, 12 authenticated-executable SECURITY DEFINER functions (reviewed application RPC allowlist; do not blanket revoke), and the private answer-key table with RLS and no direct policies (intentional mediated access).
- Repository code search found no source file named `restrict_platform_owner_bootstrap`. Its original SQL/effect has not yet been recovered from an authoritative deployment artifact or backup.

### M0 disposition

M0 remains open. The successful CI and security scan establish branch validation, not live database readiness. The following are still required before M0 can be declared complete:

1. Recover authoritative evidence for the live-only `restrict_platform_owner_bootstrap` migration.
2. Complete per-function live-definition/grant comparison against the foundation source migrations.
3. Review the 15 pending branch migrations in dependency order and prepare a separately reviewed database approval package.
4. Resolve the live school-membership and instructor assessment-scope policy gaps through an approved migration plan.
5. Keep Auth configuration changes, migration application, Edge Function deployment, and application deployment behind their separate explicit approvals.

No live database write, migration-ledger repair, Auth setting change, Edge Function deployment, preview deployment, or production deployment was performed in this follow-up.


## 2026-12-16 follow-up: latest branch CI and live test-template enforcement

- Documentation HEAD before this note: `047338a468726bb66a199fe02298113c73d0611b`.
- Push-triggered K53 CI run `49740000208` completed successfully on that HEAD.
- Push-triggered Ekhaya Security Scanning run `49740000298` completed successfully on that HEAD.
- Read-only inspection of live PostgreSQL confirms `k53_admin_create_test_template` and `k53_admin_publish_test_template` still have the older function bodies from the installed foundation baseline. The live create function checks only for at least one selected question; the live publish function checks non-empty and valid membership. Neither currently enforces the agreed 70-question maximum.
- The branch-only additive migration `20261216190000_k53_test_template_question_count_range.sql` was source-reviewed. It enforces 1–70 at both template creation and publication, and retains the current 2–6 sequential option rule, approved-question requirement, exactly-one-answer-key check, category/version matching, administrator authorization, and execute grants for authenticated callers (with public/anon revoked).
- This migration remains unapplied. The live database therefore does not yet enforce the 1–70 rule. No live SQL writes were made.
- The live function inventory confirms the K53 application RPCs are SECURITY DEFINER with empty search_path; inspected ACLs grant authenticated execution for application RPCs and do not grant anon execution. Trigger functions remain postgres-only. Full function-by-function source-body comparison is still outstanding.
- GitHub repository code search again returned zero matches for `restrict_platform_owner_bootstrap`; the live-only migration's original SQL/effect remains unrecovered from an authoritative artifact.

### Updated M0 disposition

M0 remains open. Latest CI and security scanning pass on the documentation HEAD, but live database readiness is not established. Outstanding items remain: authoritative recovery of `restrict_platform_owner_bootstrap`; full per-function source comparison; ordered review and approval packaging for all 15 pending migrations; and explicit approval before any live migration, Auth configuration, Edge Function or application deployment. No database or deployment changes were made.


## 2026-12-16 follow-up: repository migration version alignment (M0.1)

- Commit: `facc27a9bd64d081a5495555d08babefaa74b0da`.
- Reconciled the 15 foundation-era migration filenames to the exact version identifiers already present in the live Supabase migration ledger. The migration SQL blobs were reused unchanged (same Git blob SHA); this was a filename/version alignment only.
- The policy-hardening source file is mapped to live version `20261215175005` (`k53_rls_policy_lint_cleanup`) based on the previously documented effect-level policy and function ACL match. This remains effect-verified, not byte-verified.
- The live-only record `20261215175029` (`restrict_platform_owner_bootstrap`) was deliberately not given a fabricated local migration or guessed no-op. Its authoritative source remains missing and must be recovered or formally resolved before a migration push is considered safe.
- The 15 live migration versions now have matching local foundation migration version prefixes. The extra live-only record remains an explicit mismatch. The 15 later branch migrations remain pending; none was applied.
- Verification confirmed the newly versioned foundation file is present and its former filename is absent. The live Supabase migration ledger remains unchanged at 16 records.
- GitHub Actions triggered on this alignment commit: K53 CI run `49740972221` was still in progress at the time of this note; Ekhaya Security Scanning run `49740972365` completed successfully.
- No Supabase SQL, migration ledger, Auth configuration, Edge Function or application deployment was changed.

### M0.1 disposition

Repository-side version alignment is complete for the 15 evidenced mappings. This is not permission to run `supabase db push`: the unmatched live-only version `20261215175029`, outstanding function-body verification, and pending migration review must be resolved first. The 1–70 question migration remains pending and is not enforced in the live database yet.


## 2026-12-16 follow-up: M0 accelerated pending-migration and invitation-flow review

- Reviewed the 15 pending migrations in dependency order at source level, including school branding/domain registration, school test assignment, instructor-to-learner scoping, per-school sender identity, invitation storage and acceptance, test release hardening, imported question drafts, school-role hardening, answer-key upsert, variable answer options, option-level media, and the 1–70 question-count override.
- Confirmed the option-level media composite foreign key is supported by the foundation schema's existing unique constraint on `question_options(question_id,id)`.
- Confirmed the variable-option migration supersedes earlier exactly-four-option authoring and publishing checks with sequential A–F options (2–6); the final 1–70 migration retains those validations.
- Confirmed the school invitation Edge Function authenticates the caller using `auth.getUser()`, checks school-manager/platform-admin authority before creating or revoking invitations, stores only a SHA-256 token hash, and delegates acceptance to a service-role-only RPC. The RPC checks confirmed user email, expiry, active school, and existing membership before accepting.
- Confirmed per-school email settings do not store SMTP/API credentials in database columns. Sender-domain changes reset verification state. Authenticated updates are column-restricted; the provider status and verification fields are not directly writable by school managers.
- Identified and addressed a public-upload hardening issue: school branding storage now accepts PNG/JPEG/WebP only (SVG removed). The school branding and school-test-assignment migrations were also wrapped in explicit transactions.
- Branch commits for these follow-up changes: `cba41889df364a6ab4de001e9830d147251caa91` and `2acb29c62ba77a296b0b1166b15072cc5560954b`.
- Push-triggered K53 CI and Ekhaya Security Scanning both completed successfully on commit `2acb29c62ba77a296b0b1166b15072cc5560954b`.
- No Supabase migration, live data, Auth setting, Edge Function deployment, preview deployment, or production deployment was changed.

### Remaining M0 blockers

1. Recover authoritative source/effect evidence for live-only migration `20261215175029 — restrict_platform_owner_bootstrap`; do not fabricate a replacement.
2. Complete per-function source-to-live definition and ACL comparison for the foundation baseline.
3. Complete a disposable/local migration replay and focused regression test run for all 15 pending migrations, including invitation lifecycle and school-scoped access; source inspection and GitHub CI do not substitute for a database replay.
4. Prepare the consolidated, separately approved live migration and Edge Function release package. The Edge Function source is present in the branch, but no deployment has been performed.
5. Branch protection remains disabled and needs an explicit release-governance decision; no repository protection setting was changed.

M0 remains open. The 15 pending migrations remain unapplied to the live Supabase project. No live writes or deployments were performed.


## 2026-12-16 follow-up: invitation migration atomicity

- Added explicit transaction boundaries to `20261216150000_k53_school_invitations.sql` and `20261216153000_k53_atomic_invitation_acceptance.sql`. This aligns invitation table/index/policy creation and the invitation-acceptance RPC definition with the atomic migration pattern used by the other reviewed migrations.
- Commits: `9bddf1cf33b40d21fd83a102c8da6dd06ef2f83b` and `a970fbab613b289fdbec08aab30de3acad654dc0`.
- The branch push triggered K53 CI and Ekhaya Security Scanning; both were in progress at the time of this note.
- No live Supabase migration or Edge Function deployment was performed.


## 2026-12-16 follow-up: live Edge Function inventory and CORS drift

- Read-only Supabase inventory reports only one active Edge Function in project `uokpkonbobxsmhfkdxug`: `k53-ai-draft-question` (version 1, JWT verification enabled). The other school/invitation and AI import functions present in the repository are not currently deployed in this project.
- Retrieved the deployed `k53-ai-draft-question` source and compared it with the branch source. The deployed version uses wildcard `Access-Control-Allow-Origin: *`; the branch source instead calls the shared origin allowlist (`rejectDisallowedOrigin` and `corsHeadersFor`). This is a real live-vs-branch security drift. The deployed function still validates the caller JWT and restricts drafting to platform content roles, but the CORS restriction fix is not live.
- Do not deploy the branch fix without the user's separate explicit Edge Function deployment approval. Include this drift in the release approval package and test the configured allowed origins before deployment.
- Read-only inspection of the live K53 RPC inventory confirms 12 public K53 SECURITY DEFINER functions, all with empty search_path; none grants EXECUTE to anon and all grant EXECUTE to authenticated. This confirms the previously reviewed permission posture but does not replace body-by-body source comparison.
- No live Edge Function or database changes were performed.


## 2026-12-16 follow-up: live RPC comparison and authoring/count regression coverage

### Live-versus-branch RPC comparison

A fresh read-only comparison covered all 12 public `k53_*` application RPCs currently installed in Supabase against the branch's migration history.

- Five RPC bodies match the corresponding source body after whitespace normalization: `k53_admin_find_question_duplicates`, `k53_admin_get_question_answer_key`, `k53_admin_record_question_import`, `k53_admin_review_question`, and `k53_get_test_review`.
- Seven RPC bodies differ from the latest corresponding branch source. Confirmed material release deltas include:
  - `k53_admin_create_test_template`: live accepts at least one question but has no 70-question ceiling and lacks the latest complete-question/option validation.
  - `k53_admin_publish_test_template`: live has no 1–70 boundary, category consistency check, complete question/option validation, or row lock/status validation present in branch source.
  - `k53_admin_update_question`: live still requires exactly four options and updates existing answer-key rows only; branch source supports 2–6 sequential options and upserts missing answer-key rows.
  - `k53_admin_publish_content_version`: live still requires exactly four options; branch source supports 2–6 sequential A–F options and checks answer-key and duplicate-content quality gates.
- The remaining body-difference set includes `k53_admin_create_question`, `k53_start_test_session`, and `k53_submit_test`. Their live and branch bodies require a final targeted semantic diff before any assertion of equivalence; they are not counted as verified matches.
- All 12 inspected functions remain SECURITY DEFINER with empty `search_path`; none grants EXECUTE to `anon`, and all grants are limited to authenticated application use.

### Authoring and question-media regression tests added

- Added `tests/k53-authoring-regression.test.js` covering manual question fields and RPC use, 2–6 answer options, exactly-one-correct-answer UI/database validation, image checkbox and post-save attachment workflow, JPG/PNG/WebP and 10 MB upload constraints, cleanup if media metadata insertion fails, question/option media relationships, learner signed-media rendering, and 1/70 versus 0/71 boundary behavior.
- Added `supabase/tests/k53_database_contracts.sql`, a read-only SQL contract test for the installed database's 1–70 create/publish gates, exactly-one answer validation, review gate, and option-level media foreign key. It intentionally fails against the current live schema until the relevant approved migrations are applied.
- Existing static tests still cover the frontend and migration source. GitHub Actions CI is the executable Node/build regression suite; the database contract script is designed to run against a controlled Supabase database after migration application.

### Read-only live database test results (current project)

| Database contract | Current live result |
|---|---|
| Create template minimum 1 | PASS |
| Create template maximum 70 | FAIL |
| Publish template minimum 1 | FAIL |
| Publish template maximum 70 | FAIL |
| Manual question creation exactly one correct answer | PASS |
| Approval requires exactly one verified answer | PASS |
| Option-level media foreign key | FAIL |
| `question_media.option_id` column | FAIL |

These failures are expected because the relevant branch migrations remain unapplied. No live writes were made. The live database therefore does not yet satisfy the complete 1–70 or option-level media contracts.

### M0 status

Regression coverage has been expanded and the live database has been tested read-only. Full M0 sign-off remains blocked by the live-versus-branch RPC drift, the unapplied 1–70 and option-media migrations, the unmatched historical migration, and the need for a controlled disposable-database migration replay. No production database or Edge Function changes were made.


- GitHub Actions on regression-test commit `aefabcc1d4d7b715d4cb878b1d898b330be39b56` completed successfully: Node tests, Vite production build, Edge Function type-check, and Ekhaya Security Scanning all passed. The docs-only follow-up and historical test-title clarification are committed after that successful code/test run.


## 2026-12-16 follow-up: final semantic comparison of remaining RPCs

The final three live RPCs previously marked for targeted semantic comparison have now been checked against their migration definitions:

- `k53_admin_create_question`: **semantic match** with `20261215175528_k53_content_authoring_rpcs.sql`. Both enforce platform-admin authorization, draft/review content version, active category, 2–6 non-empty uniquely labelled options, exactly one correct option, and create the corresponding private answer-key rows. Differences are formatting and statement layout only.
- `k53_start_test_session`: **semantic match** with `20261215175412_k53_test_session_rpc.sql`. Both require an authenticated learner, a published template and content version, at least one approved question, lock/create the learner entitlement as needed, enforce free/Premium/Premium Plus allowances, and create a session using the template duration. Differences are formatting and statement layout only.
- `k53_submit_test`: **semantic match** with the later integrity migration `20261215184016_k53_submission_answer_integrity.sql`, not the earlier initial implementation. Both enforce exactly one answer entry per question (grouping by question ID), reject answers outside the test, score using the private answer key, consume entitlement, record the submission/usage/audit event, and make repeat submission idempotent. The live function also matches the later migration's expired-session handling: it raises on expiry without attempting an update that would be rolled back with the exception.

This closes the targeted semantic-diff task for all 12 inspected RPCs. The remaining seven mismatches are the four confirmed material drifts already listed above plus three other functions whose source bodies differ and still require migration-chain/source-history reconciliation; no further claim of equivalence is made for those.

### Controlled database replay constraint

The Supabase connector exposes development-branch creation, but that operation can incur hourly compute and other usage charges. No disposable Supabase branch has been created because the user has not approved a quoted cost. No migrations were applied to the live project. A local PostgreSQL/Supabase-compatible replay remains the no-billing alternative if the project’s existing development tooling/runtime can provide it; otherwise a cost-confirmed Supabase development branch is required.

### Updated M0 position

- **Completed:** targeted semantic comparison of the final three RPCs; all 12 RPCs now have a documented comparison outcome.
- **Still blocking M0 sign-off:** four confirmed live-vs-branch material RPC drifts; 15 pending branch migrations; live 1–70 and option-media contracts not yet installed; unmatched historical live migration record; controlled migration replay not yet performed; deployed Edge Function wildcard-CORS drift; branch protection remains disabled.
- No live database writes, Auth configuration changes, Edge Function deployments, Supabase development-branch creation, or application deployments were performed.


## 2026-12-16 follow-up: no-cost migration review and option-media cleanup risk

- Confirmed the existing `.github/workflows/ci.yml` runs Node tests, the Vite build, and Edge Function type-checks, but does not provision PostgreSQL/Supabase or replay migrations. The workflow has no database service container. The repository has no `supabase/config.toml` at the active branch path. Therefore the existing green CI result cannot be represented as a database migration replay.
- Supabase development-branch creation was not used because the quoted branch compute price is US$0.01344/hour (approximately US$9.87 for 30 days if continuously running). No branch was created and no charge was incurred.
- Source review reconfirmed the ordered option-count chain: the 16:00 release migration temporarily uses four-option checks; the 18:40 migration supersedes those authoring/content-publication checks with 2–6 sequential A–F options; the 19:00 migration supersedes the test-template create/publish functions with the agreed 1–70 inclusive question range while retaining 2–6 option validation.
- **New cleanup risk identified:** the 18:40 question-edit RPC deletes obsolete `question_options`. The 18:50 migration makes option-level `question_media` rows cascade-delete when their option is deleted. The current `ContentManager.jsx` explicitly removes the corresponding Storage object only in its manual `deleteMedia` path; the edit-save path calls the question-update RPC and does not first capture/remove Storage objects belonging to deleted options. Consequently, editing a question to remove an option that has an attached image can delete its media metadata while leaving the object in the private `k53-content` Storage bucket. This is an orphaned-object cleanup gap, not an access-control bypass. It needs a safe post-success cleanup implementation and regression test before release.
- The authoring UI still exposes the requested question-level image checkbox and opens the image manager immediately after saving the question. The manager supports whole-question or per-option attachment, multiple JPG/PNG/WebP files, and a 10 MB per-file limit. Manual answer selection is single-choice in the UI and the authoring RPC validates one correct answer.
- No code, database, Auth, Edge Function, or deployment changes were made in this review step. The Storage cleanup issue is recorded for a branch-only fix; all live changes remain behind explicit approval.

### Updated no-cost M0 disposition

The no-cost review route remains viable for source review, frontend regression tests, and CI. It does not currently provide a disposable PostgreSQL migration replay. M0 remains open. In addition to the previously listed blockers, resolve the option-media Storage orphan risk and add a regression test before declaring the media migration release-ready.


## 2026-12-16 M0 execution: option-media cleanup, migration security review, history search and local replay

### Execution baseline and branch changes

- Branch before execution: `foundation/supabase-central-k53` at `53be1290cc37bbeef9a2122ac8e85cbcfbf9efd3`.
- The branch was rechecked before changes. No alternate branch or repository was created.
- Option-media cleanup implementation commits:
  - `c363ca1b8a96e2130a9ab239a68e41a46fe9d575` — cleanup helper.
  - `09c44629d13072927cb6c6d1b80a3fa69493fd45` — regression coverage.
  - `9c0a5e9dbe03a92a51b8f2c721fbf8b6fe99ecab` — editor integration.
  - `7ff34dbdabd63225a09668989725e5490aa238f7` — retry-queue runtime compatibility correction.
- Local replay tooling commits:
  - `3adf27e48e8c1bf4a2700318b0c40e9b41a4ab3e` — minimal local Supabase CLI configuration.
  - `2e9a7b266d7c84d008e93bf0446458bb06b071b5` — disposable local replay script.
- No live Supabase SQL, migration ledger, Auth settings, Edge Function, environment variable, domain, DNS, or deployment was changed.

### Task One — option-image Storage cleanup

- The edit path now reads the current option IDs/keys and the option-level `question_media` records before calling `k53_admin_update_question`.
- It computes a cleanup plan only for images belonging to option keys removed from the submitted 2–6 option set. It validates every candidate path against the exact `questions/<question-id>/` prefix and rejects traversal/cross-question paths.
- The database RPC is called before any Storage deletion. If the RPC fails, cleanup is never invoked.
- The update RPC uses `ON CONFLICT(question_id,option_key) DO UPDATE`, so retained option rows retain their IDs; the media FK remains attached when wording changes or when an option remains.
- Whole-question media (`option_id IS NULL`) is not included in cleanup.
- A BEFORE DELETE trigger on `public.question_options` writes option-level media paths into a private cleanup queue inside the same database transaction that removes the option. If the question-update RPC rolls back, the queue insert rolls back too; no Storage deletion is attempted.
- The browser uses authenticated, platform-admin-only RPCs to list pending queue entries and acknowledge each one only after Storage confirms deletion. Storage paths are sourced from the private server queue, never accepted from a client-supplied path. Failed object deletion or queue acknowledgement remains visible and retryable across sessions/devices.
- Added `supabase/migrations/20261216191000_k53_option_media_storage_cleanup_queue.sql`, `src/k53OptionMediaCleanup.js`, and `tests/k53-option-media-cleanup.test.js`; integrated the transactional queue processor and retry control into `src/ContentManager.jsx`.
- Regression scenarios cover removed-option deletion, retained option/wording preservation, whole-question image preservation, no deletion on failed update, retry after Storage failure, queue acknowledgement failure, queue-read failure, repeat cleanup, six-to-two edits, cross-question path rejection, and trigger/RPC privilege contracts.
- No service-role key was added to browser code. Storage deletion remains an authenticated client operation; queue contents are private and queue management RPCs enforce platform-admin authorization.

### Task Two — source-level review of all 15 pending migrations

The complete migration sources were fetched from the current branch and reviewed for ordering, transaction boundaries, schema dependencies, RLS, grants, SECURITY DEFINER/search_path, tenant boundaries, invitation handling, cascade behaviour, and later function supersession. The classifications below are source-review outcomes only; none is a database replay result.

| Migration | Review | Findings / release conditions |
|---|---|---|
| `20261216090000_k53_school_white_label.sql` | PASS WITH CONDITIONS | Transactional. School-domain RLS is manager/platform-admin scoped; public lookup exposes only active-school branding for verified domains. Public branding bucket permits PNG/JPEG/WebP only; upload/update/delete are school-folder scoped. Verify policies against live Storage policy inventory during replay. |
| `20261216093000_k53_school_test_assignments.sql` | PASS WITH CONDITIONS | Transactional. Assignment reads and learner access check active school membership and assigned test state; SECURITY DEFINER functions pin empty search_path and check authenticated school/learner context. Requires cross-school replay tests. |
| `20261216110000_k53_instructor_learner_assignments.sql` | PASS WITH CONDITIONS | Transactional. Assignment table has school/instructor/learner uniqueness and active-role membership checks. Instructor reads are assignment-scoped; school managers/platform admins retain school-wide access. Validate RLS policy composition against all pre-existing permissive policies and test cross-school/unassigned learner reads. |
| `20261216130000_k53_school_email_identity.sql` | PASS WITH CONDITIONS | Transactional. No SMTP/API credentials are stored. Authenticated column grants prevent direct writes to verification token, verification timestamp and provider status; sender-domain change resets verification. Validate Edge Function verification flow in replay. |
| `20261216150000_k53_school_invitations.sql` | PASS WITH CONDITIONS | Transactional. RLS is enabled; authenticated users receive read-only access subject to school-manager/platform-admin policy; direct table writes are revoked. Pending school/email duplicates are prevented by a partial unique index. Token-hash generation and inviter authority are enforced in the invitation Edge Function, which must be deployed only after separate approval. |
| `20261216153000_k53_atomic_invitation_acceptance.sql` | PASS WITH CONDITIONS | Transactional and row-locks the invitation before acceptance; checks token-hash shape, confirmed auth email identity, expiry, active school, and existing membership; membership insert and acceptance update are atomic. EXECUTE is revoked from public/anon/authenticated and granted only to service_role. The initial function search_path is subsequently hardened by the next migration. |
| `20261216160000_k53_test_template_release_hardening.sql` | PASS WITH CONDITIONS | Transactional; administrator checks, empty search_path, revokes and authenticated grants are present. Its original exact-70 template boundary is intentionally superseded by `20261216190000`; its content publishing checks are further superseded by the 2–6 option migration. |
| `20261216170000_k53_invitation_rpc_search_path.sql` | PASS | Pins the service-role-only invitation RPC to an empty search_path after all objects in its body are schema-qualified. It must remain after the invitation acceptance definition in migration order. |
| `20261216180000_k53_imported_question_drafts.sql` | PASS WITH CONDITIONS | SECURITY DEFINER function uses empty search_path and platform-admin authorization; imports remain drafts and do not auto-approve. Its original fixed-four-option validation is intentionally superseded by `20261216184000`. |
| `20261216181000_k53_school_membership_role_hardening.sql` | PASS WITH CONDITIONS | Restricts authenticated school updates to profile/branding/contact columns; school status is platform-admin RPC only. Membership UPDATE grants are column-limited and manager policy blocks self-role changes and school-owner promotion. Confirm no other permissive UPDATE policy remains OR-combined with this policy in the replayed baseline; exercise manager self-promotion and owner-target cases. |
| `20261216182000_k53_admin_update_question_answer_key_upsert.sql` | PASS WITH CONDITIONS | SECURITY DEFINER, empty search_path, platform-admin check and authenticated-only execute grant are present. It adds/upserts verified answer keys for imported drafts. Its exact-four-option function body is intentionally superseded by `20261216184000`. |
| `20261216183000_k53_instructor_assessment_scope_hardening.sql` | PASS WITH CONDITIONS | Replaces session and answer SELECT policies so instructors require an explicit school/instructor/learner assignment; learner self-access, school-manager and platform-admin access remain. Must be tested with assigned, unassigned and cross-school fixtures. |
| `20261216184000_k53_variable_question_option_counts.sql` | PASS WITH CONDITIONS | Transactional. Replaces exact-four checks with 2–6 sequential A–F options, one correct answer, non-empty option text, and platform-admin/empty-search_path controls. The update RPC preserves existing option IDs by option-key upsert and cascades only removed option rows. Option-media Storage cleanup is implemented in the editor; run DB replay and Storage integration tests before release. |
| `20261216185000_k53_option_level_question_media.sql` | PASS WITH CONDITIONS | Adds nullable option_id and composite FK `(question_id,option_id)` to `question_options(question_id,id)` with ON DELETE CASCADE. Whole-question media remains valid. Cascade removes metadata, not Storage objects; Task One now handles the client edit path. Confirm the existing private bucket policies continue to restrict object reads/writes. |
| `20261216190000_k53_test_template_question_count_range.sql` | PASS WITH CONDITIONS | Final template create/publish override enforces 1–70 inclusive, validates approved questions, version/category consistency, 2–6 sequential options, exactly one answer key, and publishable status. It is the final override after the earlier release migration. Database replay remains outstanding. |
| `20261216191000_k53_option_media_storage_cleanup_queue.sql` | PASS WITH CONDITIONS | Adds a private queue and BEFORE DELETE trigger so option-image Storage paths are captured transactionally before FK cascade removes metadata. Queue table privileges are revoked; list/complete RPCs use SECURITY DEFINER, empty search_path and platform-admin checks, with authenticated EXECUTE only. Database replay and Storage-policy integration tests remain outstanding. |

#### Security review conclusions

- No migration in the pending chain intentionally grants broad public/anon access to private learner, answer-key, membership or invitation data.
- SECURITY DEFINER functions inspected use an empty search_path in their final migration definition; invitation acceptance is corrected by the later 17:00 migration.
- Do not apply migrations out of order: 17:00 depends on 15:30; 18:40 supersedes earlier exact-four option definitions; 18:50 depends on the option composite unique key; 19:00 is the final 1–70 template definition.
- The source review did not execute RLS or privilege-escalation probes against PostgreSQL. Membership manager policy composition, assigned/unassigned instructor access, invitation replay/revocation, and school isolation remain runtime acceptance tests.
- The previously documented four material live-vs-branch RPC drifts remain release blockers until the corresponding migrations are applied to a disposable environment and later separately approved for production. No claim is made that live RPCs have changed.

### Task Three — historical migration reconciliation

- The live ledger remains at the previously read 16 records, including live-only `20261215175029 — restrict_platform_owner_bootstrap`. No ledger mutation was made.
- Current repository branch, `main`, and `feature/coki-admin-learner-access` were checked. The two other branch trees contain no `supabase/migrations` directory or matching migration path. GitHub code search for the exact migration name returned zero results.
- The repository currently exposes three branches: the active foundation branch, `main`, and `feature/coki-admin-learner-access`. The connector did not provide an accessible tag listing in this pass; tag and workflow-artifact history therefore remain unexhausted.
- The exact original SQL has not been recovered. No replacement/no-op migration was created. Current schema security observations do not prove the historical migration's exact contents or intended effects.
- **Disposition: unresolved historical blocker.** To close it, obtain the original migration file from an authoritative developer checkout, backup, archived deployment artifact or database migration source bundle; then compare its full SQL and effects against live function definitions, grants, policies and bootstrap data. Until then, preserve the ledger mismatch and do not run a live migration push.

### Task Four — no-cost disposable database replay route

- Existing CI was inspected: it runs Node tests, Vite build, and Edge Function type-checking; it does not provision PostgreSQL/Supabase or replay migrations.
- GitHub Actions included-minute/account usage information was not exposed by the connected repository tools. A new hosted PostgreSQL workflow was therefore not added on the assumption that it is free.
- Supabase development-branch compute remains disallowed by the user's no-charge instruction; the previously quoted hourly branch cost is unchanged and no branch was created.
- Added `supabase/config.toml` and `scripts/k53-local-migration-replay.sh`. The script requires locally installed Supabase CLI, Docker Engine/Desktop and psql; it starts a local stack, runs `supabase db reset --local --no-seed`, verifies the resulting DB URL is localhost/127.0.0.1, runs the read-only database contract SQL, and destroys the local stack on exit. It does not read project secrets or use a remote URL.
- **Replay status: NOT RUN in this execution.** This environment does not expose a local Docker/Supabase runtime. The missing historical migration also means a successful local replay of the checked-in files cannot yet be treated as an exact reconstruction of the 16-record live baseline. The script is a reproducible zero-cloud-cost route for the checked-in migration chain once run on a machine with the free prerequisites; recover the historical migration before claiming a complete live-equivalent baseline replay.

### CI evidence and current release disposition

- Initial option-media cleanup CI exposed one regression-test failure: the test runtime lacked browser localStorage, so the first retry could not find its queued item. The helper was corrected to keep an in-memory fallback for runtimes without localStorage.
- On commit `7ff34dbdabd63225a09668989725e5490aa238f7`, K53 CI run `49748207366` completed both jobs successfully: Node tests, Vite production build, and Edge Function type-check. Ekhaya Security Scanning run `49748207361` completed successfully.
- The earlier failed K53 CI run `49748041189` on `9c0a5e9dbe03a92a51b8f2c721fbf8b6fe99ecab` is retained as evidence of the caught and corrected test issue; it is not the final status.
- Local PostgreSQL/Supabase migration replay, database contract SQL, live Storage integration, RLS runtime probes, and the historical source recovery remain NOT RUN or BLOCKED as described above.
- M0 remains OPEN. Branch implementation and source review have advanced, but the missing historical migration and unexecuted disposable DB replay prevent release sign-off.


### Task One reliability refinement — server-side transactional cleanup queue

- The first branch-only client queue implementation was superseded after reviewing the crash window between successful question update and Storage deletion. The final approach records cleanup work in PostgreSQL via a BEFORE DELETE trigger on `question_options`, in the same transaction as option removal.
- New migration: `20261216191000_k53_option_media_storage_cleanup_queue.sql`. It stores only question-scoped paths in a private schema table; the browser cannot directly read/write that table. Platform-admin-only SECURITY DEFINER RPCs expose pending records and acknowledge them after successful Storage deletion.
- This eliminates the browser-local retry limitation and makes cleanup durable across refreshes/devices. If the update fails, the trigger's queue insert rolls back; if Storage deletion fails, the queue item remains for retry.
- Final relevant commits: `947c83bd17e0926a7021362f8c6d1ccce36f42da` (migration), `4d6c4bae853d130434727038bc023e9dedf98fa1` (queue processor), `bd6c59589f59e05378082a518d37e99bf1b99086` (editor integration), and `6267ce994144e3965d70ffd5cb8c8bb865f74671` (trigger/RPC regression contract).
- The new migration is pending and has not been applied to the live Supabase project. The existing option-media source review classification now includes this 16th migration; runtime validation remains part of the outstanding local database replay.


## 2026-12-16 M0.2 — database security acceptance preparation

### Environment check

- Attempted to discover local replay prerequisites in the execution environment.
- Docker CLI is not installed; Supabase CLI and psql are also unavailable. The local replay script was therefore **not executed**. No attempt was made to install system packages or access a remote database as a substitute.
- The local replay script's final message was corrected to say that Supabase services are stopped on exit; it does not claim that Docker volumes are destroyed. Each run performs a fresh `supabase db reset --local` before assertions.

### Expanded read-only database acceptance checks

Extended `supabase/tests/k53_database_contracts.sql` to assert:

- The private option-media cleanup queue exists and grants no direct SELECT/INSERT/DELETE to anon or authenticated roles.
- The question-option BEFORE DELETE trigger exists and is a DELETE trigger.
- Its trigger function is SECURITY DEFINER and pins an empty search_path.
- Pending-list and acknowledgement RPCs are SECURITY DEFINER, pin an empty search_path, permit authenticated invocation only, and do not grant anon or PUBLIC execution.
- School membership update policy prevents self-updates and restricts assignable roles to school_admin, instructor and learner.
- Instructor session and answer policies require an explicit `school_instructor_learners` assignment.
- School invitation policy and table grants remain read-only to authenticated school managers/platform admins, with no anon SELECT or direct authenticated writes.
- The contract file remains read-only: it uses catalogue inspection and raises exceptions on failed assertions; it does not create fixtures or alter schema/data.

Added a Node regression assertion that ensures these database acceptance contracts remain present in the checked-in SQL. These are executable checks prepared for the disposable replay; they have **not** been executed against PostgreSQL in this environment.

### Historical migration search extension

- GitHub commit search for `restrict_platform_owner_bootstrap` returned no commits.
- GitHub code search returned no matching source file.
- Repository releases endpoint returned no releases.
- The first 100 repository Actions artifacts were inspected; the available artifacts are security scan SARIF reports, not migration-source archives.
- The original SQL remains unrecovered. An authoritative developer checkout, backup, or deployment source bundle is still required.

### Current M0.2 disposition

- Source-level migration review: completed for 16 pending migrations, including the new cleanup queue migration.
- Database security acceptance SQL: expanded and committed; NOT RUN.
- Local disposable replay: BLOCKED by absent Docker, Supabase CLI and psql in this execution environment.
- Historical migration: unresolved.
- Live database and production: untouched.
- Do not use the remote project as a replay target and do not apply migrations to live as a substitute for M0.2.


## 2026-12-16 follow-up: authoritative source search and free PostgreSQL harness

### Search for the live-only migration source

The exact migration identifier and filename variants were searched again across:
- All branches of `Luxolog/Ekhaya-k53` (`main`, `feature/coki-admin-learner-access`, and `foundation/supabase-central-k53`).
- Repository commit history by the exact expected path.
- GitHub code search for `restrict_platform_owner_bootstrap`, `20261215175029`, `platform_owner_bootstrap`, and related terms.
- The related `Luxolog/inganathi-k53` and `Luxolog/coki-driving-school` repositories.
- GitHub Actions artifacts already available in the repository.

**Result: original SQL not recovered.** No replacement migration was created. The live ledger remains unchanged. The exact effect of this live-only migration remains unknown and must be obtained from an authoritative developer checkout, backup, database source bundle, or deployment archive.

### Free isolated PostgreSQL test environment established

To avoid a paid Supabase development branch, CI now provisions a disposable PostgreSQL 15 service container. The harness:
- Creates synthetic `auth` and `storage` schemas and the minimum test roles/functions required by repository SQL.
- Applies every SQL migration file present in this branch in version order.
- Runs `supabase/tests/k53_database_contracts.sql`.
- Uses only the temporary GitHub Actions database; it does not connect to the live Supabase project.
- Explicitly omits the unrecovered live-only migration. A test-only stub is provided for the legacy `public.rls_auto_enable()` ACL dependency, and pgcrypto lookup is shimmed to mirror the Supabase extension schema.

At commit `90b5034121d0a6d9a607ce51fa031698603ac964`:
- K53 CI run `49766193751`: **success**, including the disposable PostgreSQL migration replay and database contract job.
- Ekhaya Security Scanning run `49766193768`: **success**.

### What this proves — and what it does not

This is a meaningful improvement: all checked-in migration SQL now replays successfully on PostgreSQL 15 with the documented Supabase compatibility stubs, and the database contract assertions pass.

It does **not** prove:
- Production migration-history parity or equivalence to Supabase Auth/Storage internals.
- The missing `restrict_platform_owner_bootstrap` effect.
- Full RLS behaviour under actual authenticated JWT contexts.
- Multi-learner/school concurrency, end-to-end assessment submission, or browser refresh recovery.
- Production readiness.

### Updated disposition

The repository now has a free, repeatable PostgreSQL CI replay path. M1 can advance to synthetic database runtime tests on that harness. M0 production reconciliation remains blocked until the missing historical migration is recovered and its effect is independently verified. No live migration, Auth setting, deployment, or paid infrastructure was changed.


## 2026-12-16 follow-up: authenticated school-scope RLS runtime discovery

The disposable PostgreSQL runtime suite exercised authenticated reads against the branch's school-scoped test-session policies. The first run failed because the policies query `public.school_instructor_learners`, but the authenticated role did not have SELECT privilege on that table.

Added the additive migration:
- `20261216230000_k53_instructor_assignment_policy_read_grant.sql`
- Grants SELECT to `authenticated`; the existing table RLS read policy remains responsible for filtering rows to platform admins, school managers, or the instructor's own assignments.

After this change, the expanded synthetic M1 suite passed, including personal-vs-school session separation, two-school isolation, learner-to-school membership enforcement, authenticated draft RPC access, direct draft-table denial, and cross-learner draft privacy.

CI at `4cf92e40327fc3ad671a18db7fe25d25e3e1ad36`:
- K53 CI `49767586827`: success.
- Ekhaya Security Scanning `49767586689`: success.

This is evidence of a genuine branch-level permission correction, not evidence that the missing production migration has been recovered. The live-only `restrict_platform_owner_bootstrap` SQL remains unavailable; no live database or migration ledger was modified.


## 2026-12-17 read-only live ledger confirmation

- Re-read the live migration ledger through the connected Supabase project `uokpkonbobxsmhfkdxug` on 2026-12-17. It still contains the same 16 records listed in the mapping above, including `20261215175029 — restrict_platform_owner_bootstrap` and `20261215175005 — k53_rls_policy_lint_cleanup`.
- The branch still has no matching source file for the live-only bootstrap migration. The `k53_policy_hardening` to `k53_rls_policy_lint_cleanup` mapping remains an effects-based alias requiring reviewed proof, not a verified exact-source match.
- No live SQL, migration ledger, Auth configuration, data, Edge Function or deployment was changed. This was a read-only ledger query.
- Disposition remains: preserve the ledger; do not run `supabase db push`; recover the historical migration from an authoritative developer checkout, backup or deployment source artifact, then perform full object/effect reconciliation before release operations.


## 2026-12-17 follow-up: historical source recovery search and live RPC snapshot

- Repeated read-only recovery search across the current repository branch and its available GitHub history/code search for `restrict_platform_owner_bootstrap`, migration version `20261215175029`, and related bootstrap terms. No original SQL or matching source file was found.
- Reconfirmed that no guessed/no-op replacement migration is appropriate: the migration ledger entry exists live, but the exact historical effect remains unverified.
- Read-only live PostgreSQL catalog inspection retrieved current SECURITY DEFINER function definitions, identity arguments and function settings. Results are recorded in `docs/LIVE_RPC_DRIFT_AUDIT_2026-12-17.md`; the snapshot corroborates pinned empty search_path and owner/learner checks on current RPCs, and identifies concrete live/branch drift for variable option counts and template size limits.
- This catalog snapshot is current-state evidence only. It cannot prove original migration SQL or all object-level historical effects.
- **Status unchanged:** migration reconciliation remains blocked on authoritative recovery of the live-only migration, full foundation object/effect comparison, and review/approval of pending security hardening. No live data, schema, ledger, Auth settings, Edge Functions or deployments changed.
