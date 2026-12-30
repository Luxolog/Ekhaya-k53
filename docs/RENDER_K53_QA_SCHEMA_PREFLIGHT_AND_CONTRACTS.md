# Render K53 QA — Schema Preflight & Contract Checklist

Date: 2026-12-30
Branch: `migration/render-postgres-k53-only-20261230`
Target: Render QA database only

## Why this is the next gate

The repository's Supabase migration history includes app schema, RLS/JWT authorization, Supabase Auth, private Storage, and SECURITY DEFINER RPCs. A plain PostgreSQL dump/replay is not a valid migration because it would preserve Supabase-specific assumptions while leaving the Render app without its identity, API, and media services.

The QA target must be treated as a clean destination. Before installing a reviewed Render-specific bundle, collect a catalog baseline and confirm it has no application objects that could collide.

## Read-only preflight SQL

Run these individually with the Render Postgres read-only query interface:

```sql
-- Database identity and server version
select current_database() as database_name,
       current_user as connected_role,
       version() as postgres_version;

-- Schemas (exclude system schemas)
select schema_name
from information_schema.schemata
where schema_name not in ('pg_catalog', 'information_schema')
  and schema_name not like 'pg_toast%'
order by schema_name;

-- User tables and views
select table_schema, table_name, table_type
from information_schema.tables
where table_schema not in ('pg_catalog', 'information_schema')
  and table_schema not like 'pg_toast%'
order by table_schema, table_name;

-- Functions/routines
select routine_schema, routine_name, routine_type,
       data_type as return_type
from information_schema.routines
where routine_schema not in ('pg_catalog', 'information_schema')
order by routine_schema, routine_name;

-- Constraints
select constraint_schema, table_name, constraint_name, constraint_type
from information_schema.table_constraints
where constraint_schema not in ('pg_catalog', 'information_schema')
order by constraint_schema, table_name, constraint_name;

-- Indexes
select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname not in ('pg_catalog', 'information_schema')
order by schemaname, tablename, indexname;
```

## Required schema domains in the future reviewed bundle

- Question bank, categories, question choices, correct-answer storage and image metadata
- Test library, test-question ordering, publication status and learner assignment
- School, owner/instructor/learner memberships and invitation lifecycle
- Learner test attempts, durable answer drafts, submission, score and result history
- Learner activity, study-time and single-device/session enforcement
- Study manual and school-specific imported draft content
- Audit/cleanup/maintenance tables required by current workflows

## Authorization and service contracts (not optional)

- Server-side authenticated identity; no client-supplied school/user IDs trusted without verification
- Explicit school/role membership checks on every school-scoped request
- Instructor access limited to assigned learners where specified
- Learner access limited to published tests assigned to that learner
- Admin/owner capabilities separately authorized
- Private question/option images served only through an authenticated media endpoint or short-lived signed object URLs
- Correct answer keys never returned to learner clients before grading
- Every write workflow preserves transaction boundaries and idempotency expectations
- Audit/cleanup routines cannot be invoked by anonymous or ordinary learner roles

## Exit criteria

- Target DB identity is confirmed and schema baseline captured.
- A reviewed Render-specific DDL/API design is approved by tests before any SQL is applied.
- Migration runner dry-run lists only reviewed numbered Render SQL files.
- Schema installation succeeds transactionally and catalog counts match the bundle.
- Data transfer remains a separate phase; no user/auth/media data copied as part of schema installation.
- Contract, security denial, builder, assignment, learner attempt, scoring and image authorization tests pass.

## Current status

Preflight checklist only. No schema DDL or data import has been applied to Render QA. Supabase is unchanged and remains rollback.
