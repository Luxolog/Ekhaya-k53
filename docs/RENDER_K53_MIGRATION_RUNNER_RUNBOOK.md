# K53 Render PostgreSQL Migration Runner (Staging Only)

This is a safe, server-side migration harness for the isolated Render QA database. It intentionally does not try to replay Supabase migrations, move application data, or switch the frontend.

## Safety guarantees

- Requires a separate Render PostgreSQL connection string in `RENDER_DATABASE_URL`; never use a Vite/client environment variable.
- Refuses to run unless `K53_MIGRATION_TARGET=render-qa` is explicitly set.
- Requires TLS and validates the target is a PostgreSQL connection.
- Uses a dedicated `migration_meta` ledger to track each migration file and SHA-256.
- Takes a transaction per migration file; errors roll back that file.
- Supports `--dry-run` (default) and explicit `--apply`.
- Blocks `--apply` unless `K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED=YES` is explicitly set after a separate full schema/API parity review. This is a safety acknowledgment, not a substitute for user approval or tests.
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
K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED=YES node scripts/render-k53-migrate.mjs --apply
```

## Review workflow

1. Add a numbered SQL file to `scripts/render-migrations/`.
2. Have it reviewed for schema completeness, auth/tenant checks, least-privilege grants, and private media design.
3. Run dry-run and confirm the target is the Render QA database.
4. Set `K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED=YES` only after full schema/API parity review and explicit authorization; apply with `--apply` only after review.
5. Verify catalog contracts and application security tests before importing data or connecting the app.

This tool does not itself prove migration completeness or authorize deployment.
