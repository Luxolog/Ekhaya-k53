# K53 Five-Milestone Execution — Initial Audit

Audit date: 2026-12-15
Repository: `Luxolog/Ekhaya-k53`
Branch: `foundation/supabase-central-k53`
Latest audited commit: `969d391bd3325fabe4d1eac71c1f54d264f6585d`
Supabase project: `uokpkonbobxsmhfkdxug`

## Verified baseline

- Supabase project is `ACTIVE_HEALTHY`.
- GitHub K53 CI passed for `969d391bd3325fabe4d1eac71c1f54d264f6585d`.
- GitHub security scanning passed for the same commit.
- The connected project currently records 16 applied migrations.
- The development branch contains 23 migration files.
- The connected project currently exposes one active Edge Function: `k53-ai-draft-question`.
- The database currently has two schools, two school memberships, one content version, three categories, one question, four question options, zero test templates, zero sessions and zero submissions.
- The private answer-key table has RLS enabled and is not exposed in the public table listing.
- All listed public K53 tables have RLS enabled.

## Migration reconciliation — open issue

The 23 repository migration files comprise 15 foundation/content migrations and 8 additional school/assessment hardening migrations. The database history reports 16 applied migrations. The database history includes a separately named `restrict_platform_owner_bootstrap` migration, while the repository's foundation migration filenames do not provide a one-to-one filename/name match for every recorded migration (including `k53_rls_policy_lint_cleanup` versus `k53_policy_hardening`).

Do not infer that the repository and database histories are reconciled from counts alone. Before any migration execution, compare the SQL effects and schema state for every baseline migration, identify the extra historical migration, and prepare an explicit reconciliation map. No migration was applied during this audit.

The eight repository migrations not represented in the database's 16-entry migration history are:

1. `20261216090000_k53_school_white_label.sql`
2. `20261216093000_k53_school_test_assignments.sql`
3. `20261216110000_k53_instructor_learner_assignments.sql`
4. `20261216130000_k53_school_email_identity.sql`
5. `20261216150000_k53_school_invitations.sql`
6. `20261216153000_k53_atomic_invitation_acceptance.sql`
7. `20261216160000_k53_test_template_release_hardening.sql`
8. `20261216170000_k53_invitation_rpc_search_path.sql`

These remain prepared in GitHub only. Their associated school tables/functions are not yet present in the live schema.

## Security findings

Supabase issue inspection reports:
- One warning: leaked-password protection is disabled.
- Twelve warnings for authenticated execution of SECURITY DEFINER functions. Database inspection confirms the listed functions have an empty search_path and EXECUTE for authenticated users; the project design uses internal platform-admin checks for privileged operations and learner/session ownership checks for learner operations. These warnings require documented per-function authorization review, not blanket revocation.
- The existing live school policies still permit instructor-role access through broad school-role predicates in several directories/results policies. The branch migration `20261216110000_k53_instructor_learner_assignments.sql` is intended to narrow that access to explicitly assigned learners, but is not applied. Treat instructor data isolation as unverified on the live database until the migration is reviewed and released.

## Milestone status

| Milestone | Status | Evidence / blocker |
|---|---|---|
| 1. Database and security | In progress | Schema and advisors inspected; migration-history reconciliation and complete RPC/policy review remain. |
| 2. School onboarding | In progress / blocked for live verification | UI and Edge Function code exist on branch; invitation, branding, assignment and email migrations/functions are not released. |
| 3. Content and assessments | In progress | Authoring/import tools exist; live question bank contains only one placeholder question and no test templates. |
| 4. End-to-end testing | Blocked | No verified published K53 content/test template; school workflows are not released. |
| 5. Pilot preparation | Blocked | Depends on milestones 1–4 and approved release actions. |

## Required external configuration

- `OPENAI_API_KEY` is required for AI-assisted question drafting/import; configuration has not been verified.
- `RESEND_API_KEY` is required for school email sending; configuration has not been verified.
- School-specific DNS records and approved application origins must be configured before domain/email verification can be tested.
- Leaked-password protection should be enabled in Supabase Auth settings after owner review.

## Guardrails observed

No migrations were applied. No Edge Functions were deployed. No preview or production deployment was made. No school was activated. No production branch merge was made.

## Next execution actions

1. Reconcile migration history and verify every baseline migration's actual effects.
2. Audit every SECURITY DEFINER function body and all school-related RLS policies.
3. Verify all frontend RPC calls against database signatures.
4. Fix any confirmed issues on this development branch and add regression tests.
5. Continue school onboarding and assessment workflow verification with controlled test data.
