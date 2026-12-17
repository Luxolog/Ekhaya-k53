# K53 — Live school/membership/instructor RLS drift audit

Audit date: 2026-12-17
Repository: Luxolog/Ekhaya-k53
Branch: foundation/supabase-central-k53
Live project: uokpkonbobxsmhfkdxug (Ekhaya Central Platform)

## Method

Read-only catalog inspection of live `pg_policies` and `information_schema.role_column_grants` for schools, school_memberships, test_sessions and test_answers. Compared live definitions with the pending branch migrations:
- `20261216181000_k53_school_membership_role_hardening.sql`
- `20261216183000_k53_instructor_assessment_scope_hardening.sql`

No DDL, data mutation, migration push, Auth change or deployment performed.

## Live findings

### Schools
Live policies:
- Insert requires `owner_user_id = auth.uid()` and `status = 'pending'`.
- Update policy permits school managers or platform administrators.
- Authenticated currently has table-level UPDATE access, which permits attempted updates to status/owner fields subject to RLS.

Pending branch migration narrows authenticated UPDATE to `name, slug, branding, contact_email, contact_phone, updated_at` and adds a platform-admin-only status RPC. This addresses a real privilege-surface gap, but should be checked against the current school-management UI and intended owner-change workflow before applying.

### School memberships
Live INSERT policy limits role to school_admin/instructor/learner and status to invited/active, with school-manager check.
Live UPDATE policy allows a school manager or platform administrator, without the new row's role/status restrictions.
Authenticated currently has table-level UPDATE access.

Pending migration revokes table UPDATE and grants only role/status column updates; its policy excludes the manager's own membership, excludes school_owner in the old-row predicate, and restricts the new role to school_admin/instructor/learner. This prevents self-promotion and creation of another owner through the ordinary manager update path. Platform administrators retain policy access.

Review note: manager role/status updates to other members remain intentionally possible under this migration. Confirm whether school managers may promote another member to school_admin and activate/invite members; if not, tighten the allowed target roles/statuses before release. No decision was assumed in this audit.

### Instructor assessment visibility
Live sessions policy currently grants visibility to:
- the learner who owns the session,
- platform admins,
- any school member whose school role is owner/admin/instructor.

Live answers policy inherits the same school-role-wide visibility by joining the session.

Pending branch migration replaces instructor-wide school visibility with an explicit `school_instructor_learners` assignment check for both sessions and answers, while retaining learner, school manager and platform-admin access. This is a confirmed live privacy-scope gap and a necessary release hardening item.

## Release disposition

- Both migrations are relevant and close verified live policy gaps.
- They remain branch-only. Do not apply them without explicit approval.
- Run isolated PostgreSQL policy/role tests before release for:
  1. school owner cannot change own role or activate school directly;
  2. manager cannot grant school_owner or self-promote;
  3. platform admin can manage status/roles as intended;
  4. instructor sees assigned learner sessions and answers only;
  5. instructor cannot see unassigned learner work in the same school;
  6. learners see only their own work;
  7. school managers retain expected school-wide access;
  8. member invite/activation and manager promotion behavior matches product policy.

## Unresolved M0 source reconciliation

The live-only migration `20261215175029 restrict_platform_owner_bootstrap` is still missing from the branch source tree. Catalog inspection of current policies/functions is not a substitute for the original migration text or a reviewed effects reconstruction. Recover the authoritative source/effect before migration-ledger reconciliation or any live migration operation.

## Guardrails

This audit was read-only. No live migration, schema or policy was changed. No deployment, merge, Auth update, DNS change or paid infrastructure action occurred.
