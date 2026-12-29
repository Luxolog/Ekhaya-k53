#!/usr/bin/env bash
set -Eeuo pipefail

# Disposable PostgreSQL contract harness for repository migrations only.
# This intentionally does NOT claim equivalence with Supabase production:
# the live-only 20261215175029 restrict_platform_owner_bootstrap source is
# unavailable and is not recreated or silently substituted here.

: "${DATABASE_URL:?DATABASE_URL must point to the disposable CI PostgreSQL service}"
# Default CI mode accepts only disposable local PostgreSQL.
# Remote mode is opt-in and fail-closed for the named short-lived Render QA DB only.
if [[ "${K53_ALLOW_ISOLATED_RENDER_QA:-}" == "true" ]]; then
  node -e 'const u=new URL(process.env.DATABASE_URL); if(!["postgres:","postgresql:"].includes(u.protocol))process.exit(2); if(!u.hostname.includes("render"))process.exit(3); if(!/ekhaya[-_]k53[-_]qa[-_]db/i.test(u.pathname)){console.error("Remote target must be the isolated ekhaya-k53-qa-db database");process.exit(4)}'
else
  case "$DATABASE_URL" in
    *localhost*|*127.0.0.1*|*postgres*) ;;
    *) echo "Refusing non-local DATABASE_URL (set K53_ALLOW_ISOLATED_RENDER_QA=true only for the isolated Render QA workflow)" >&2; exit 4 ;;
  esac
fi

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
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant select on auth.users to authenticated;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner uuid, metadata jsonb not null default '{}'::jsonb
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text)
returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
create extension if not exists pgcrypto with schema extensions;
create or replace function public.gen_random_bytes(integer)
returns bytea language sql volatile as $wrapper$ select extensions.gen_random_bytes($1) $wrapper$;
create or replace function public.rls_auto_enable()
returns trigger language plpgsql as $function$ begin return new; end; $function$;
SQL

while IFS= read -r migration; do
  echo "Applying repository migration: $migration"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' -print | sort)

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
SQL

echo "Seeding synthetic school content security identities and records..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/k53-ci-seed-school-content-security.sql

echo "Running published school-content tenant isolation RLS checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/security/k53_school_published_content_tenant_isolation.sql

echo "Running school lifecycle and assigned learner revocation checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/security/k53_school_lifecycle_assignment_guard.sql

echo "Running school-role content mutation permission regression checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/security/k53_school_content_permission_regression.sql

echo "Running K53 database contracts against disposable PostgreSQL..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_database_contracts.sql

echo "Running synthetic M1 learner runtime acceptance checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_m1_runtime_acceptance.sql

echo "Running synthetic M2 invitation runtime acceptance checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_m2_invitation_runtime.sql

echo "Running school learner-assignment security contract checks..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_live_reconciliation_security_contract.sql

echo "Running school study-time limit and date-window contracts..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_school_study_settings_contract.sql

echo "Running one-device session replacement and RLS contracts..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_single_device_session_contract.sql

echo "Running first school owner -> invited student -> assigned test -> scored result acceptance..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_first_school_first_student_test_acceptance.sql

echo "Running SECURITY DEFINER RPC authorization regression contracts..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_security_definer_rpc_contracts.sql

echo "PASS: migration replay, tenant isolation, lifecycle revocation, database contracts, M1/M2 runtime checks, and first-school/student/test acceptance."
echo "LIMIT: synthetic Supabase auth/storage stubs; missing live-only migration omitted; not production parity. No live login/email/provider test."
