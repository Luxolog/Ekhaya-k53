# K53 Historical Bootstrap Migration Recovery — Evidence Addendum

Date: 2026-12-21
Repository: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live project: `uokpkonbobxsmhfkdxug`
Scope: read-only forensic recovery; no live mutation.

## Outcome

The original SQL file for live migration version `20261215175029`, name `restrict_platform_owner_bootstrap`, remains unavailable in repository source, PR patches, and searchable commit history. The exact historical SQL is therefore **not recovered**.

However, its likely security effect is now better corroborated by direct catalog inspection. Record this as effect evidence, not source recovery or byte-level equivalence.

## Direct live catalog evidence

Read-only queries on 2026-12-21 returned:

1. Migration ledger contains:
   - `20261215175029 — restrict_platform_owner_bootstrap`
   - `20261219183232 — k53_school_scoped_content_and_school_status_rpc`
2. `public.platform_user_roles` has a single SELECT policy:
   - `platform_roles_select_self_or_admin`
   - permissive SELECT to `authenticated`
   - predicate: row user_id equals `auth.uid()`, or `private.is_platform_admin()`
3. Table grants for `platform_user_roles` show `authenticated` has SELECT, but no INSERT, UPDATE or DELETE. `anon` has no SELECT/INSERT/UPDATE/DELETE. Catalog results also show extra REFERENCES/TRIGGER/TRUNCATE grants in the broader public table set; do not confuse those with role-row mutation privileges and do not treat them as proof of original migration intent.
4. The live `private.is_platform_admin()` helper is SECURITY DEFINER, STABLE, uses an empty search_path, and returns true only when the caller's own `auth.uid()` has a role in `platform_owner`, `content_admin`, or `support_admin`.
5. Repository setup documentation states that the first owner account was provisioned only after email verification and that users cannot self-promote. This is operational documentation, not proof of the historical migration body.

## Safe effect reconstruction (not original migration SQL)

The presently observable security posture is consistent with a migration intended to prevent ordinary client roles from self-inserting or modifying platform-owner role rows while allowing users to read their own role and platform admins to read role records.

This is only an effect-level hypothesis. The original migration may have:
- revoked table privileges,
- changed RLS policies,
- restricted a bootstrap function or trigger,
- or performed additional controls not inferable from the current catalog.

Because later migrations and manual operations can overwrite historical effects, do not create a replacement migration marked as the original or insert/repair the migration ledger based on this inference.

## Related migration source recovered

PR #1 patch contains the full source for the live migration name `k53_school_scoped_content_and_school_status_rpc` under the earlier repository filename:

`supabase/migrations/20261217120000_k53_school_scoped_content_and_school_status_rpc.sql`

The live ledger version is `20261219183232`, so filename/version differs. The recovered SQL adds school_id columns and indexes, school-manager policies for questions/templates, published-content read policies, and the platform-admin-only school-status RPC. It is a source candidate; it still needs exact effect comparison and dependency review before any live release.

## Acceptance/reconciliation requirements

- Keep the live migration ledger unchanged.
- Do not create a fake/no-op migration to match the historical name.
- Obtain original bootstrap SQL from a deployment artifact, database backup, developer checkout, or authenticated Supabase migration history export if one exists.
- Compare source and current catalog: RLS enablement/force state, every policy, table ACLs and column grants, functions/procedures and EXECUTE ACLs, triggers, role memberships, constraints, and audit/owner bootstrap paths.
- Re-run branch migration replay and negative tests on disposable PostgreSQL after exact sources are assembled.
- Acceptance cases: authenticated user cannot insert/update/delete own or another user's platform role; anon cannot read or mutate role rows; user can read own role; platform admin can read roles; unverified/new account cannot self-promote; answer keys remain private; tenant isolation and assignment enforcement remain intact.
- Explicitly record that PostgreSQL CI replay is a disposable branch test and does not emulate Supabase Auth, live JWTs, or prove production readiness.

## Decision

**Historical source not recovered; live effect partially corroborated; not safe to apply or ledger-repair.**

No live schema, data, migration history, Auth setting, Edge Function, or deployment was changed.
