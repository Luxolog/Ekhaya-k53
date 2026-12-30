begin;

-- Render QA migration 002: identity, sessions, schools and memberships.
-- No passwords or Supabase Auth hashes are imported by this DDL.
-- App requests must be mediated by the Render API; client DB access is prohibited.


create table if not exists k53_app.users (
  id uuid primary key default gen_random_uuid(),
  email_normalized text not null unique check (email_normalized = lower(trim(email_normalized))),
  display_name text not null default '',
  account_status text not null default 'active'
    check (account_status in ('active','invited','suspended','disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add owner referential integrity for builder rows created by migration 001.
do $migration$
begin
  if not exists (select 1 from pg_constraint where conname = 'builder_tests_created_by_fk' and conrelid = 'k53_app.builder_tests'::regclass) then
    alter table k53_app.builder_tests
      add constraint builder_tests_created_by_fk foreign key (created_by) references k53_app.users(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'builder_questions_created_by_fk' and conrelid = 'k53_app.builder_questions'::regclass) then
    alter table k53_app.builder_questions
      add constraint builder_questions_created_by_fk foreign key (created_by) references k53_app.users(id) on delete restrict;
  end if;
end
$migration$;

create table if not exists k53_app.auth_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references k53_app.users(id) on delete cascade,
  provider text not null check (length(trim(provider)) > 0),
  provider_subject text not null check (length(trim(provider_subject)) > 0),
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  unique (provider, provider_subject)
);

create table if not exists k53_app.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references k53_app.users(id) on delete cascade,
  token_hash char(64) not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_seen_at timestamptz,
  user_agent_hash char(64),
  check (expires_at > created_at)
);
create index if not exists sessions_user_expiry_idx
  on k53_app.sessions(user_id, expires_at desc);
create index if not exists sessions_active_token_idx
  on k53_app.sessions(token_hash, expires_at)
  where revoked_at is null;

create table if not exists k53_app.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_by uuid not null references k53_app.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists k53_app.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references k53_app.schools(id) on delete cascade,
  user_id uuid not null references k53_app.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','instructor','learner')),
  status text not null default 'active' check (status in ('invited','active','suspended','removed')),
  invited_by uuid references k53_app.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, user_id)
);
create index if not exists school_memberships_user_status_idx
  on k53_app.school_memberships(user_id, status);
create index if not exists school_memberships_school_role_idx
  on k53_app.school_memberships(school_id, role, status);

create table if not exists k53_app.invitations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references k53_app.schools(id) on delete cascade,
  email_normalized text not null check (email_normalized = lower(trim(email_normalized))),
  role text not null check (role in ('admin','instructor','learner')),
  token_hash char(64) not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  invited_by uuid not null references k53_app.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index if not exists invitations_school_email_idx
  on k53_app.invitations(school_id, email_normalized, expires_at)
  where accepted_at is null and revoked_at is null;

create table if not exists k53_app.audit_events (
  id bigserial primary key,
  actor_user_id uuid references k53_app.users(id) on delete set null,
  school_id uuid references k53_app.schools(id) on delete set null,
  event_type text not null check (length(trim(event_type)) > 0),
  target_type text,
  target_id uuid,
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_school_created_idx
  on k53_app.audit_events(school_id, created_at desc);
create index if not exists audit_events_actor_created_idx
  on k53_app.audit_events(actor_user_id, created_at desc);

comment on table k53_app.sessions is
  'Store only SHA-256 hashes of random bearer tokens; never persist plaintext tokens.';
comment on table k53_app.invitations is
  'Store only hashed one-time invitation tokens; API must enforce expiry, role limits and single acceptance.';
comment on table k53_app.audit_events is
  'Server-authored audit trail. Never accept actor_user_id as trusted client input.';

commit;

