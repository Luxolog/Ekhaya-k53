# K53 Live Tenant-Isolation Policy Diff — Read-only Evidence — 2026-12-23

Repo: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Scope: direct live catalog inspection and comparison with branch migration sources. No live changes made.

## Summary

The branch's school-specific and individual-assignment protections are **not present in the inspected live schema/policies**. This is not a small migration-ledger discrepancy: the current live published-content policies are permissive and broad, and the live schema does not contain the individual assignment table required by the newer policy/RPC source. Do not onboard a real school to this live project until approved reconciliation and negative tests.

## Direct live catalog snapshot

Queried `pg_policies` for `content_versions`, `questions`, `test_templates`, `question_options`, `question_media`, `school_test_learner_assignments`, `school_test_templates`, `school_memberships`, `test_sessions`, `test_submissions`, and `test_answers`.

Observed live SELECT policies:

- `content_versions_read_published_or_admin`: authenticated can read any published version or platform-admin rows; no school-specific notes/assignment check.
- `questions_read_published_or_admin`: authenticated can read approved questions whenever their content version is published; policy does not restrict by school assignment.
- `test_templates_read_published_or_admin`: authenticated can read any published template; no assignment guard.
- `question_options_read_published_or_admin` and `question_media_read_published_or_admin`: authenticated can read child records for approved questions in published content; no assignment gate.
- Live has no listed `school_test_learner_assignments` or `school_test_templates` policies because those tables are absent in the inspected schema.

The live catalog also shows school manager policies on school-owned questions/templates, but those do not narrow the broad existing published SELECT policies: RLS permissive policies combine by OR. No corresponding restrictive lifecycle/assignment SELECT guards were present on the inspected content tables.

## Branch source comparison

### `20261219170000_k53_school_published_content_tenant_isolation.sql`
Adds tenant-aware published content conditions using school ownership and membership/assigned school template links. Its source references `public.school_test_templates`, which was not found in the live schema snapshot. Treat as candidate logic, not directly executable migration evidence; validate its dependencies and intended relationship model.

### `20261219190000_k53_school_individual_test_assignments.sql`
Defines `school_test_learner_assignments`, assignment read/insert/delete policies, manager assignment RPC and school-specific test-start wrapper. It also replaces generic `k53_start_test_session(uuid)` with active-school, active learner-membership, assignment and school-stamped session checks. The assignment table is absent live and the captured live generic start function lacks those checks.

### `20261219191000_k53_school_content_individual_assignment_rls.sql`
Replaces published content policies with assignment-aware access, then adds restrictive SELECT guards for templates, content versions, questions, options and media so older permissive policies cannot OR-open school content. These restrictive guards are absent live in the inspected `pg_policies` output.

### `20261217120000_k53_school_scoped_content_and_school_status_rpc.sql`
Branch source adds `school_id` to questions/templates, manager policies and a guarded status RPC. Live has school-related columns and manager policies in some objects, but exact effect equivalence is not proven. Migration version/name mismatch and live-only ledger source recovery remain open.

## Risk and readiness

- Tenant content confidentiality is not established by the live published SELECT policies.
- Individual assignment is not enforced by live schema/policy or captured generic test-start RPC.
- Branch restrictive RLS guard migrations are needed to prevent permissive-policy OR exposure, but must first be replayed and validated against a faithful baseline.
- Branch source references tables/metadata conventions whose complete dependencies and data model must be checked; do not blindly push the migrations.
- No live table, policy, RPC, grant, migration ledger, data, Auth setting or deployment was changed.

## Required safe sequence

1. Build an exact dependency map for school content versions, templates, question sets, assignments and their child rows; confirm every referenced table/column exists in branch migrations and intended data model.
2. Recover trusted original SQL or approved desired-state evidence for live-only migration versions and the same-version policy-hardening discrepancy.
3. Replay the complete proposed forward correction in disposable PostgreSQL, including a faithful live baseline and synthetic school A/B + assigned/unassigned learners.
4. Test direct PostgREST SELECT on every content/child table; generic start RPC for assigned, unassigned, suspended school, inactive learner and cross-school learner; manager assignment creation/deletion; school-owner result reporting; central published content still readable.
5. Prepare reviewed, forward-only reconciliation SQL, change inventory, backup/rollback limits and exact post-change checks.
6. Obtain explicit `APPROVE` before any live migration, grant/policy/function change, merge, deployment or pilot activation.

CI was green on commit `1f17fab7986d347e5a7cb4714cc69710b36fe6de` for disposable branch tests. That green run does not prove live tenant isolation or Supabase Auth/email readiness.
