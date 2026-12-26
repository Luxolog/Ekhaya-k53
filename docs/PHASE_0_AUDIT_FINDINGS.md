# Ekhaya K53 Phase 0 Audit Findings

**Audit date:** 2026-12-26  
**Branch reviewed:** `fix/school-admin-elevate-import-20261224`  
**Database reviewed:** Supabase project `uokpkonbobxsmhfkdxug` (`ekhaya-k53-platform`)  
**Production:** Not changed. This is an inspection report only.

## Existing foundation confirmed
- Supabase project is ACTIVE_HEALTHY; migrations include platform foundation, answer-key protection, test session/scoring RPCs, content authoring, question media, question quality gates, school tenancy, branding, assignments, invitations, instructor learner assignments, school manuals/progress, import drafts and question option media.
- Public tables inspected have RLS enabled. Schema contains school memberships with roles school_owner, school_admin, instructor and learner.
- Core content tables exist: content_categories, content_versions, questions, question_options, question_media, private.question_answer_keys, test_templates and test_sessions.
- Study content tables exist: study_manuals, study_manual_chapters, study_manual_assets, school_study_manual and school_study_manual_assignments, learner_study_progress and learner_activity_events.
- School operations tables exist: schools, school_memberships, school_invitations, school_test_learner_assignments, instructor_learner_assignments, school_study_settings and learner entitlements.

## High-priority gaps / risks
1. **Question format limitation:** `public.questions.question_type` currently has a check constraint allowing only `single_choice`. This blocks clean modelling of statement/combination question formats requested by the product owner. Needs a reviewed migration, data compatibility plan and authoring/player support; do not simply remove the constraint without end-to-end handling.
2. **Authoring acceptance not yet proven:** DB has categories, options and question media, but no authenticated browser functional test has confirmed the Question Bank Save, edit, category assignment, image upload/preview or refresh persistence.
3. **School customer workflow not yet proven:** Existing tables/RPCs do not establish that a school owner can onboard a learner, assign a test, learner can complete it, and the school sees accurate results. End-to-end acceptance tests are required.
4. **Tenant isolation requires adversarial verification:** RLS is enabled, but need two test schools and two user roles to prove cross-tenant read/write denials across schools, learners, assignments, content, tests, results, study progress and storage.
5. **Security linter findings:** Supabase reports a public anonymous EXECUTE grant on SECURITY DEFINER function `k53_get_school_branding_by_domain(text)` (may be intentional for custom-domain branding; verify function only returns public branding and uses safe search_path/input handling). It also reports 37 SECURITY DEFINER functions callable by authenticated users; audit each RPC's internal authorization and search_path before changing grants. Leaked-password protection is disabled. Two RLS policies have auth-call initplan performance warnings.
6. **Question/category version lifecycle:** Need test that drafts can be safely deleted/previewed, published content is protected, revisions preserve historical test results, and FK references do not leave orphaned options/media or block normal admin actions.
7. **Dashboard truthfulness:** Current main.jsx overview includes hardcoded “Foundation ready” rows. Replace these with real status/health indicators or clearly label them as roadmap, so admins are not misled into thinking workflows are verified.

## Recommended audit/build order
- First: fix and acceptance-test Question Bank authoring (Save feedback, category CRUD/link, optional image upload, MCQ and combination-question formats, editing, refresh persistence).
- Second: test content version preview/delete with safe draft fixtures and verify published versions are protected.
- Third: build a dedicated automated two-school tenant-isolation suite using test users/data; verify RLS and RPCs.
- Fourth: complete learner assignment -> study/practice -> timed test -> server scoring -> school report with real school accounts.
- Fifth: security review of SECURITY DEFINER functions, password protection setting, storage policies and logs.
- Sixth: staging pilot checklist, onboarding and support diagnostics.

## Evidence and limits
This audit used repository source, Supabase table/foreign-key metadata, migration history, `pg_policies` and Supabase security/performance lint findings. It did not run an authenticated browser walkthrough or destructive test against user records. No production data was altered. Findings must be closed with code and functional evidence, not merely marked complete.
