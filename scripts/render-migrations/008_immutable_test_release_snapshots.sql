-- Render K53 migration 008: immutable release snapshots for published tests.
-- QA branch only. Draft builder records remain editable; learner delivery uses
-- release snapshot tables, not mutable builder rows or exposed answer keys.
-- Apply after migrations 001-007. No data copy or deployment.

begin;

create table if not exists k53_app.builder_test_releases (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references k53_app.builder_tests(id) on delete restrict,
  release_number integer not null check (release_number > 0),
  release_status text not null default 'published' check (release_status in ('published','retired')),
  title_snapshot text not null check (length(trim(title_snapshot)) > 0),
  question_count integer not null check (question_count between 1 and 70),
  pass_mark_percent numeric(5,2) not null default 80 check (pass_mark_percent between 0 and 100),
  created_by uuid not null references k53_app.users(id) on delete restrict,
  published_at timestamptz not null default now(),
  retired_at timestamptz,
  unique (test_id, release_number),
  check ((release_status = 'published' and retired_at is null)
      or (release_status = 'retired' and retired_at is not null))
);

create unique index if not exists builder_test_one_current_release_uq
  on k53_app.builder_test_releases(test_id) where release_status = 'published';
create index if not exists builder_test_releases_published_idx
  on k53_app.builder_test_releases(release_status, published_at desc);

create table if not exists k53_app.builder_test_release_questions (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references k53_app.builder_test_releases(id) on delete restrict,
  source_question_id uuid references k53_app.builder_questions(id) on delete set null,
  position integer not null check (position between 1 and 70),
  prompt_snapshot text not null check (length(trim(prompt_snapshot)) > 0),
  image_object_key_snapshot text,
  unique (release_id, position)
);

create table if not exists k53_app.builder_test_release_options (
  id uuid primary key default gen_random_uuid(),
  release_question_id uuid not null references k53_app.builder_test_release_questions(id) on delete restrict,
  position integer not null check (position between 1 and 6),
  option_text_snapshot text not null check (length(trim(option_text_snapshot)) > 0),
  is_correct boolean not null,
  unique (release_question_id, position)
);

create index if not exists builder_release_questions_order_idx
  on k53_app.builder_test_release_questions(release_id, position);
create index if not exists builder_release_options_order_idx
  on k53_app.builder_test_release_options(release_question_id, position);

-- Published snapshot rows are append-only; retirement is a release-header state
-- change only. No UPDATE/DELETE of snapshot question or option content is allowed.
create or replace function k53_app.prevent_release_snapshot_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if tg_op = 'UPDATE' or tg_op = 'DELETE' then
    raise exception 'Published test release snapshot content is immutable' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from k53_app.builder_test_releases r
    where r.id = new.release_id and r.release_status <> 'published'
  ) then
    raise exception 'Cannot add snapshot content to a retired release' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists builder_release_question_snapshot_lock_trg on k53_app.builder_test_release_questions;
create trigger builder_release_question_snapshot_lock_trg
before insert or update or delete on k53_app.builder_test_release_questions
for each row execute function k53_app.prevent_release_snapshot_mutation();

drop trigger if exists builder_release_option_snapshot_lock_trg on k53_app.builder_test_release_options;
create trigger builder_release_option_snapshot_lock_trg
before insert or update or delete on k53_app.builder_test_release_options
for each row execute function k53_app.prevent_release_snapshot_mutation();

-- Release header may only transition published -> retired. All other fields,
-- including test link, title, count, pass mark, creator and publish timestamp freeze.
create or replace function k53_app.prevent_release_header_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Test releases cannot be deleted' using errcode = '23514';
  end if;
  if old.release_status = 'retired' then
    raise exception 'Retired release is immutable' using errcode = '23514';
  end if;
  if new.id is distinct from old.id or new.test_id is distinct from old.test_id
     or new.release_number is distinct from old.release_number
     or new.title_snapshot is distinct from old.title_snapshot
     or new.question_count is distinct from old.question_count
     or new.pass_mark_percent is distinct from old.pass_mark_percent
     or new.created_by is distinct from old.created_by
     or new.published_at is distinct from old.published_at
     or new.release_status not in ('published','retired')
     or (new.release_status = 'retired' and new.retired_at is null)
     or (new.release_status = 'published' and new.retired_at is not null) then
    raise exception 'Release header fields are immutable; only retirement is permitted' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists builder_test_release_header_lock_trg on k53_app.builder_test_releases;
create trigger builder_test_release_header_lock_trg
before update or delete on k53_app.builder_test_releases
for each row execute function k53_app.prevent_release_header_mutation();

comment on table k53_app.builder_test_releases is
  'Versioned publication metadata. Build snapshots server-side in one transaction after content QA; learner assignments must reference release_id.';
comment on table k53_app.builder_test_release_questions is
  'Immutable prompt/order/media snapshot used for learner delivery; do not serve source IDs as authorization.';
comment on table k53_app.builder_test_release_options is
  'Immutable answer option snapshot. Learner API must omit is_correct; scoring service alone may read answer key.';

commit;
