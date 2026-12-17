#!/usr/bin/env bash
set -Eeuo pipefail

# Disposable PostgreSQL contract harness for repository migrations only.
# This intentionally does NOT claim equivalence with Supabase production:
# the live-only 20261215175029 restrict_platform_owner_bootstrap source is
# unavailable and is not recreated or silently substituted here.

: "${DATABASE_URL:?DATABASE_URL must point to the disposable CI PostgreSQL service}"
case "$DATABASE_URL" in
  *localhost*|*127.0.0.1*|*postgres*) ;;
  *) echo "Refusing non-local DATABASE_URL" >&2; exit 4 ;;
esac

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema storage;
create schema extensions;
create table auth.users (
  id uuid primary key,
  email text unique,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create or replace function auth.uid()
returns uuid language sql stable
as $function$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$function$;
-- Match the minimal Supabase grants required for authenticated JWT identity helpers.
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Test-only fixture lookup; production Supabase auth.users remains private.
grant select on auth.users to authenticated;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid,
  metadata jsonb not null default '{}'::jsonb
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text)
returns text[] language sql immutable
as $$ select string_to_array(name, '/') $$;
create extension if not exists pgcrypto with schema extensions;

-- Supabase exposes pgcrypto through the extensions schema, while one legacy
-- table default uses the unqualified name. Mirror that lookup for this harness.
create or replace function public.gen_random_bytes(integer)
returns bytea language sql volatile
as $wrapper$ select extensions.gen_random_bytes($1) $wrapper$;

-- The historical foundation assumes this legacy project helper exists.
-- Provide a test-only trigger-function stub so the migration's ACL revocation
-- can be exercised; it is not installed as a trigger and is not production SQL.
create or replace function public.rls_auto_enable()
returns trigger language plpgsql
as $function$ begin return new; end $function$;
SQL

# The missing live-only bootstrap migration is deliberately not included.
# Apply the exact SQL files present in this branch in lexical version order.
while IFS= read -r migration; do
  echo "Applying repository migration: $migration"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' -print | sort)

# Supabase service_role bypasses RLS and receives broad table access by design.
# Mirror that platform role behaviour in this disposable PostgreSQL harness.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
SQL

echo "Seeding synthetic school content security identities and records..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/k53-ci-seed-school-content-security.sql

echo "Running school-role content mutation permission regression checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/security/k53_school_content_permission_regression.sql

echo "Running K53 database contracts against disposable PostgreSQL..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_database_contracts.sql

echo "Running synthetic M1 learner runtime acceptance checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_m1_runtime_acceptance.sql

echo "Running synthetic M2 invitation runtime acceptance checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_m2_invitation_runtime.sql

echo "PASS: repository migration replay, database contracts, and synthetic M1/M2 runtime checks."
echo "LIMIT: synthetic Supabase auth/storage stubs; missing live-only migration omitted; not production parity."
