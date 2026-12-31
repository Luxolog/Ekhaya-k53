-- Render K53 migration 012: native Render authentication credentials and one-time email tokens.
-- Password hashes only; raw passwords and one-time tokens are never persisted.
begin;

create table if not exists k53_app.auth_credentials (
  user_id uuid primary key references k53_app.users(id) on delete cascade,
  password_salt char(32) not null check (password_salt ~ '^[a-f0-9]{32}$'),
  password_hash char(128) not null check (password_hash ~ '^[a-f0-9]{128}$'),
  password_updated_at timestamptz not null default now(),
  failed_login_count integer not null default 0 check (failed_login_count >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists k53_app.auth_email_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references k53_app.users(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email','password_reset')),
  token_hash char(64) not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at > created_at)
);
create index if not exists auth_email_tokens_user_purpose_idx
  on k53_app.auth_email_tokens(user_id, purpose, expires_at desc)
  where consumed_at is null;

alter table k53_app.users
  add column if not exists email_verified_at timestamptz;

comment on table k53_app.auth_credentials is
  'Native Render K53 password credentials. Passwords are scrypt-derived with per-user random salts.';
comment on table k53_app.auth_email_tokens is
  'Hashed, single-use verification and password-reset tokens. Raw tokens are delivered out-of-band only.';

commit;
