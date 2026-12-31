# Ekhaya K53 — Supabase to Render feature parity matrix

**Branch:** `migration/render-postgres-k53-only-20261230`  
**Review date:** 2026-12-31  
**Result:** Migration apply remains blocked pending parity, auth/API and media-storage design.

## Source inventory

Repository currently contains **79 Supabase SQL migrations** in `supabase/migrations`. Render draft bundle contains 11 numbered SQL areas with separate preflight/verify/test files. This matrix groups the source migrations by functional contract. It is a coverage inventory, not a claim that each Render implementation has been validated.

| Supabase source migration(s) | Contract / behavior | Render draft coverage | Status / required evidence |
|---|---|---|---|
| `20261215174942_k53_platform_foundation`, `20261215175005_k53_policy_hardening`, `20261215175051_protect_k53_answer_keys` | Core schema, tenant and policy security, answer key protection | 001/005/010 foundation/integrity/scoring | **Partial** — prove API authorization and prevent client answer-key exposure |
| `20261215175412_k53_test_session_rpc`, `20261215184016_k53_submission_answer_integrity`, `20261216202000_k53_submission_integrity_hardening` | Test start/submit RPC, valid answers and submission integrity | 004/005/010 | **Partial** — contract equivalence, recovery and expiry still need coverage |
| `20261215175528_k53_content_authoring_rpcs`, `20261215175640_k53_completed_test_review`, `20261215175749_k53_admin_content_grants`, `20261215175807_k53_test_template_admin` | Admin question/test authoring, grants, review | 001/007/008 | **Partial** — all admin actions, draft editing and permissions need mapping |
| `20261215180257_k53_question_media_captions`, `20261216184000_k53_variable_question_option_counts`, `20261216185000_k53_option_level_question_media`, `20261224120000_question_media_display_dimensions` | Captions, 2–6 options, per-option media and image dimensions | 001/007 may model some media fields | **Gap** — verify exact columns, storage IDs, delivery and option media |
| `20261215182110_k53_admin_question_editing`, `20261215182114_k53_admin_question_answer_key_read`, `20261216182000_k53_admin_update_question_answer_key_upsert` | Edit saved questions, authorized answer-key review/update | 001/005 | **Partial** — privilege separation and complete API parity unverified |
| `20261215182119_k53_question_import_history`, `20261215182123_k53_question_quality_gates`, `20261216180000_k53_imported_question_drafts`, `20261224130000_k53_imported_question_drafts_support_two_to_six_options` | Import history, review drafts, quality gate, variable options | 001/007 | **Gap** — import pipeline, provenance, batch/error reports and image import need mapping |
| `20261215184240_k53_foreign_key_indexes`, `20261224150000_k53_question_bank_category_status_indexes` | Query performance and integrity indexes | Across bundle | **Unverified** — inventory all indexes and run plans/contract checks |
| `20261216090000_k53_school_white_label`, `20261216120000_k53_school_scoped_content_and_school_status_rpc` | School branding, school status and scoped content | 002/007 | **Partial** — domain/branding and status API not proven |
| `20261216093000_k53_school_test_assignments`, `20261216110000_k53_instructor_learner_assignments`, `20261219190000_k53_school_individual_test_assignments`, `20261219191000_k53_school_content_individual_assignment_rls`, `20261223190000_k53_central_test_school_assignment_and_policy_fix` | School/instructor/individual learner assignment and tenant access | 003/006/009 | **Partial** — assignment roles and tenant policies require behavioral tests |
| `20261216130000_k53_school_email_identity`, `20261216150000_k53_school_invitations`, `20261216153000_k53_atomic_invitation_acceptance`, `20261216170000_k53_invitation_rpc_search_path`, `20261216233000_k53_invitation_exact_email_binding`, `20261216234000_k53_invitation_token_hash_column_privacy` | Email identity, secure invitations, exact email binding and atomic acceptance | 002 | **Gap** — invitation schema/API and token lifecycle must be demonstrated |
| `20261216160000_k53_test_template_release_hardening`, `20261223100000_k53_canonical_school_content_ownership` | Safe publication and canonical school content ownership | 006/008/009 | **Partial** — verify release immutability and edit-after-release behavior |
| `20261216181000_k53_school_membership_role_hardening`, `20261216183000_k53_instructor_assessment_scope_hardening`, `20261217100000_k53_school_admin_role_elevation_hardening`, `20261223150000_k53_school_role_limits` | Role boundaries, instructor scope, role elevation, seat limits | 002/003/007 | **Gap** — policy matrix and adversarial cross-tenant tests required |
| `20261216191000_k53_option_media_storage_cleanup_queue` | Media cleanup lifecycle | None explicit in current bundle | **Gap** — define Render-compatible storage cleanup and orphan handling |
| `20261216213000_k53_durable_answer_drafts_and_session_recovery`, `20261216220000_k53_submission_uses_saved_drafts_and_persists_expiry`, `20261228133000_k53_independent_test_learner_start_and_drafts`, `202612300005_submission_must_match_saved_drafts`, `202612300006_submission_expiry_returns_structured_result`, `202612300007_submission_integrity_and_expiry_combined` | Durable drafts, resume, expiry, submit saved answers and structured outcomes | 004/005/010 | **Partial** — restart/resume/expired submission E2E tests required |
| `20261216230000_k53_instructor_assignment_policy_read_grant`, `20261216231000_k53_instructor_assignment_write_grants`, `20261216232000_k53_school_test_template_table_grants`, `20261224140000_k53_school_domains_authenticated_table_grants` | Privileged grants and domain table access | 002/003/007 | **Gap** — replace Supabase grants/RLS with least-privilege API roles |
| `20261217120000_k53_school_scoped_content_and_school_status_rpc`, `20261217130000_k53_school_content_authoring_rpcs`, `20261219170000_k53_school_published_content_tenant_isolation` | School content management and tenant isolation | 007/008 | **Partial** — test tenant leakage and school-owned content mutations |
| `20261221140000_k53_school_immediate_answer_feedback` | Immediate learner feedback policy | 010 | **Unverified** — confirm configurable behavior and no answer-key leakage |
| `20261223120000_k53_school_study_time_enforcement`, `20261223130000_k53_single_device_session_enforcement`, `20261223140000_k53_device_guard_security_definer_rpcs` | Study time and single-device session/device lease enforcement | 002/004/005 | **Gap** — equivalent trusted server guard, lease renewal/revoke and race tests needed |
| `20261223170000_k53_school_owner_submission_visibility`, `20261223180000_k53_school_owner_reporting_device_guard` | Owner results/reporting scope and device guard integration | 011 | **Partial** — report query authorization and owner/instructor visibility tests needed |
| `20261224120000_k53_milestone4_test_marks`, `20261228134000_k53_independent_test_submission_scoring` | Marks, scoring and independent test results | 010/011 | **Partial** — score calculation parity and tamper-proof result tests required |
| `20261224160000_k53_school_elevate_import_drafts`, `20261224170000_k53_school_study_manual` | School learning content and study manual | 007 | **Gap** — data models, files, permissions and app contracts must be included |
| `20261225100000_k53_learner_login_activity` | Learner login activity/audit | 002/011 | **Gap** — durable event capture and school scoped visibility need validation |
| `20261227140000_k53_admin_question_bank_fast_path`, `20261227190000_k53_question_bank_limit_before_aggregation`, `20261227200000_k53_admin_question_bank_status_summary`, `20261228100000_k53_admin_question_bank_paged_rpc` | Admin question bank optimized queries, paging and status summaries | 001/007 | **Gap** — API response contract, limits and query performance need parity tests |
| `20261227220000_k53_publish_test_question_count_gate`, `20261228120000_k53_independent_test_library`, `20261228135000_k53_submission_one_answer_per_question` | Publish count gate, independent test library, one answer/question | 001/006/008/010 | **Partial** — boundary and invalid submission tests required |
| `202612300001_simple_test_builder_question_bank`, `202612300002_builder_correct_answer`, `202612300003_builder_edit_question`, `202612300004_builder_publish_learner_images`, `202612300008_reapply_device_lease_guards_after_test_rpc_updates` | Latest builder, answer selection, edit, learner image display and guard reapplication | 001/005/007/008/010 | **Partial** — must test latest app workflow against Render API, not just schema |

## Cross-cutting blockers

1. **Authentication:** staging frontend currently depends on Supabase Auth. Define replacement/adapter, user identity mapping, reset/verification flows, and learner/school session lifecycle before cutover.
2. **Authorization:** Supabase RLS and grants do not automatically transfer to Render PostgreSQL. Build a server/API layer with explicit tenant checks, role permissions, answer-key restrictions and rate/abuse protection.
3. **Storage:** SQL migration cannot move Supabase Storage images/documents. Decide object storage, private/public paths, signed delivery, ownership, import and cleanup.
4. **Contract coverage:** enumerate all app-used RPCs, table views, storage buckets and edge functions; map each to Render implementation and tests.
5. **Data migration:** define IDs, references, migration order, row counts, media checksum/metadata checks, cutover, rollback and no-loss reconciliation.
6. **Testing:** apply SQL to disposable local PostgreSQL first; execute all verification scripts; add security/tenant isolation and functional E2E checks. Only then use Render QA dry-run/apply.

## QA acceptance workflow

- Admin creates and names a test.
- Add/import/edit questions and images; set correct answer securely.
- Preview/audit and publish a valid release.
- Assign release to a school and learner.
- School adds/invites learner; learner signs in.
- Learner starts, saves/resumes, answers and submits.
- Server scores and stores immutable result.
- School owner/instructor sees only permitted learner results/progress.
- Verify expiry, duplicate answer, cross-tenant, answer-key leakage and device-session failure cases.

**Decision: no schema apply or app cutover until the matrix rows are resolved and verified.**
