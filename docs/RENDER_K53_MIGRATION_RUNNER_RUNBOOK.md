# K53 Render PostgreSQL Migration Runner (Staging Only)

This is a safe, server-side migration harness for the isolated Render QA database. It intentionally does not try to replay Supabase migrations, move application data, or switch the frontend.

## Safety guarantees

- Requires a separate Render PostgreSQL connection string in `RENDER_DATABASE_URL`; never use a Vite/client environment variable.
- Refuses to run unless `K53_MIGRATION_TARGET=render-qa` is explicitly set.
- Requires TLS and validates the target is a PostgreSQL connection.
- Uses a dedicated `migration_meta` ledger to track each migration file and SHA-256.
- Takes a transaction per migration file; errors roll back that file.
- Supports `--dry-run` (default) and explicit `--apply`.
- Does not read or connect to Supabase, Auth, Storage, or any production database.
- Does not embed credentials or copy data.
- Migration SQL must be manually reviewed and placed in `scripts/render-migrations/`; runner rejects files outside that folder and records checksums.

## Important current limitation

The existing Supabase migrations are not directly portable as a complete Render app schema: they depend on Supabase-managed Auth, Storage, PostgREST role/JWT context, RLS helpers, and security-definer RPCs. This runner is infrastructure only. Do not populate its migration folder with a blind concatenation of the Supabase history. A Render-specific reviewed schema/API migration bundle must be prepared and validated first.

## Setup

Install dependency in the migration workspace:

```sh
npm install pg
```

Set environment variables only in a trusted shell or server-side Render environment:

```sh
export RENDER_DATABASE_URL='postgresql://...'
export K53_MIGRATION_TARGET='render-qa'
```

Inspect pending scripts:

```sh
node scripts/render-k53-migrate.mjs --dry-run
```

Apply reviewed SQL scripts to the QA database:

```sh
node scripts/render-k53-migrate.mjs --apply
```

## Review workflow

1. Add a numbered SQL file to `scripts/render-migrations/`.
2. Have it reviewed for schema completeness, auth/tenant checks, least-privilege grants, and private media design.
3. Run dry-run and confirm the target is the Render QA database.
4. Apply with `--apply` only after review.
5. Verify catalog contracts and application security tests before importing data or connecting the app.

This tool does not itself prove migration completeness or authorize deployment.


## Interrupted apply and recovery

The migration SQL file's own transaction commits before the runner inserts its checksum row in `migration_meta.applied_migrations`. These are two separate commits. If the process or connection fails in that short interval, the DDL may have committed while its ledger row is absent.

- Do not assume an absent ledger row means no DDL ran.
- Reconnect to the exact QA database and inspect the affected migration's verify SQL and catalog objects first.
- The current 001–006 scripts use repeatable patterns (create-if-not-exists, replace functions, drop/recreate triggers) for intended retry, but a partial or manually altered schema still requires reconciliation.
- Once the verify query confirms the full migration is present and matches the reviewed file, insert its filename and exact SHA-256 into the ledger using a trusted operator workflow, or safely rerun the migration and let the runner record it. Never manually mark a migration complete based only on its filename.
- If the ledger row exists but its checksum differs, stop; do not overwrite the checksum or continue blindly.

No schema application has been performed by this documentation update.
