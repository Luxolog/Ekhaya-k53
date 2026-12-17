# K53 School Content Boundary — Migration Review Findings (Branch Only)

Reviewed on 2026-12-17 against:
- `20261216181000_k53_school_membership_role_hardening.sql`
- `20261216183000_k53_instructor_assessment_scope_hardening.sql`
- `20261216184000_k53_variable_question_option_counts.sql`
- `20261216190000_k53_test_template_question_count_range.sql`

## Findings

### Confirmed protections in inspected branch SQL
- Content authoring, imported-question draft creation, content-version publishing, test-template creation and test publishing RPCs explicitly require `private.is_platform_admin()`.
- School managers' direct UPDATE grant on `schools` is narrowed to selected profile fields; status changes use a platform-admin RPC.
- Membership UPDATE grants are column-scoped to role/status and policy excludes self-update and school_owner target role for non-platform admins.
- Instructor visibility to sessions/answers is narrowed to learners explicitly assigned through `school_instructor_learners`; school managers and platform admins retain broader intended access.

### Important scope distinction
The two school/instructor hardening migrations protect school lifecycle, membership escalation and learner assessment privacy. They are not themselves a comprehensive content table/storage policy audit.

### Still unverified
- Effective grants and RLS for direct INSERT/UPDATE/DELETE on `questions`, `question_options`, `test_templates`, `test_template_questions`, `content_versions`, notes/manual/material tables and private answer-key tables.
- Storage bucket policies for authoring uploads, manuals, notes, question media and content release assets.
- All school-role direct calls against every platform content RPC, including any newly added operations.
- Isolated database execution of role-specific denial and allowed-operation tests.
- Full school dashboard journey against a disposable test tenant.

## Release decision
**Not yet security-certified.** Reviewed SQL provides meaningful platform-admin checks on named authoring RPCs and hardening on school/instructor operations, but direct table/storage permissions and isolated runtime tests remain outstanding.

Do not apply these migrations to live Supabase or reconcile migration history without explicit approval and recovery of the missing authoritative live-only migration source. No live changes or deployment occurred during this review.
