# K53 Isolated School Content Permission Regression Suite

This suite is a **branch-side test harness specification + SQL assertion script**. It must be run only against a disposable local Supabase/Postgres test database populated by the branch migrations and synthetic test identities. It does not connect to or mutate the production Supabase project.

## Run

1. Start a disposable Supabase local stack or PostgreSQL instance with Supabase auth/storage schemas and roles.
2. Apply branch migrations in timestamp order to that isolated instance.
3. Seed synthetic platform-admin, school-owner, school-admin, instructor, learner identities and a draft test/content version, category, question/options, test template and media object.
4. Run `psql "$K53_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/security/k53_school_content_permission_regression.sql`.
5. Require exit code 0 and archive the output as CI evidence. Never point `K53_TEST_DATABASE_URL` at production.

## Scope / safety

- The script uses synthetic IDs and transaction-local role/JWT claims only.
- It asserts school-role denials for direct table writes and protected RPCs, and platform-admin positive control.
- Any missing table/function is reported as a setup failure; do not skip it to obtain a green result.
- Storage API behavior still needs an HTTP-level test against the local Supabase Storage service; SQL policy checks alone do not prove signed URL or upload behavior.
- A successful run is required before marking the school content boundary security-certified.

## CI

Add this to a local/CI job with a disposable database service and migration bootstrap. Do not configure production secrets or deploy workflows as part of this test.
