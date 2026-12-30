-- Render K53 migration 007: school ownership, shared content scope and categories.
-- QA branch only. Apply after migrations 001-006. No data copy or deployment.
-- Existing records are retained as platform-shared legacy content; an explicit
-- review/promotion step is required before assigning legacy tests to schools.

begin;

alter table k53_app.builder_tests
  add column if not exists school_id uuid references k53_app.schools(id) on delete restrict,
  add column if not exists content_scope text not null default 'platform_shared'
    check (content_scope in ('platform_shared','school_owned')),
  add column if not exists archived_at timestamptz;

alter table k53_app.builder_questions
  add column if not exists school_id uuid references k53_app.schools(id) on delete restrict,
  add column if not exists content_scope text not null default 'platform_shared'
    check (content_scope in ('platform_shared','school_owned')),
  add column if not exists category_id uuid,
  add column if not exists source_type text not null default 'manual'
    check (source_type in ('manual','import','legacy','external')),
  add column if not exists source_reference text,
  add column if not exists moderation_status text not null default 'approved'
    check (moderation_status in ('draft','pending_review','approved','rejected','archived'));

-- Scope consistency: shared records have no school owner; school-owned records do.
alter table k53_app.builder_tests
  add constraint builder_tests_scope_owner_check
  check ((content_scope = 'platform_shared' and school_id is null)
      or (content_scope = 'school_owned' and school_id is not null));

alter table k53_app.builder_questions
  add constraint builder_questions_scope_owner_check
  check ((content_scope = 'platform_shared' and school_id is null)
      or (content_scope = 'school_owned' and school_id is not null));

create table if not exists k53_app.question_categories (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references k53_app.schools(id) on delete restrict,
  content_scope text not null check (content_scope in ('platform_shared','school_owned')),
  name text not null check (length(trim(name)) between 1 and 120),
  normalized_name text generated always as (lower(trim(name))) stored,
  description text not null default '',
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid not null references k53_app.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((content_scope = 'platform_shared' and school_id is null)
      or (content_scope = 'school_owned' and school_id is not null))
);

create unique index if not exists question_categories_shared_name_uq
  on k53_app.question_categories(normalized_name)
  where content_scope = 'platform_shared';
create unique index if not exists question_categories_school_name_uq
  on k53_app.question_categories(school_id, normalized_name)
  where content_scope = 'school_owned';
create index if not exists question_categories_scope_status_idx
  on k53_app.question_categories(content_scope, school_id, status, name);

alter table k53_app.builder_questions
  add constraint builder_questions_category_fk
  foreign key (category_id) references k53_app.question_categories(id) on delete restrict;

create index if not exists builder_questions_scope_category_idx
  on k53_app.builder_questions(content_scope, school_id, category_id, moderation_status, created_at desc);
create index if not exists builder_tests_scope_status_idx
  on k53_app.builder_tests(content_scope, school_id, status, created_at desc);

-- Reject linking a question into a test when owner scope is incompatible.
-- Shared test may only use shared questions; school test may use questions owned
-- by that school or approved platform-shared content.
create or replace function k53_app.enforce_test_question_content_scope()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare
  v_test_scope text;
  v_test_school uuid;
  v_question_scope text;
  v_question_school uuid;
  v_question_status text;
begin
  select content_scope, school_id into v_test_scope, v_test_school
    from k53_app.builder_tests where id = new.test_id;
  if not found then
    raise exception 'Test does not exist' using errcode = '23503';
  end if;

  select content_scope, school_id, moderation_status
    into v_question_scope, v_question_school, v_question_status
    from k53_app.builder_questions where id = new.question_id;
  if not found then
    raise exception 'Question does not exist' using errcode = '23503';
  end if;

  if v_question_status <> 'approved' then
    raise exception 'Only approved questions can be added to a test' using errcode = '23514';
  end if;

  if v_test_scope = 'platform_shared' and v_question_scope <> 'platform_shared' then
    raise exception 'Platform-shared test cannot contain school-owned questions' using errcode = '23514';
  end if;

  if v_test_scope = 'school_owned'
     and not (v_question_scope = 'platform_shared'
       or (v_question_scope = 'school_owned' and v_question_school = v_test_school)) then
    raise exception 'Question scope does not match test owner school' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists builder_test_question_content_scope_trg on k53_app.builder_test_questions;
create trigger builder_test_question_content_scope_trg
before insert or update of test_id, question_id
on k53_app.builder_test_questions
for each row execute function k53_app.enforce_test_question_content_scope();

-- Category must belong to same scope/school as its question.
create or replace function k53_app.enforce_question_category_scope()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_cat_scope text; v_cat_school uuid;
begin
  if new.category_id is null then return new; end if;
  select content_scope, school_id into v_cat_scope, v_cat_school
    from k53_app.question_categories where id = new.category_id;
  if not found or v_cat_scope is null or v_cat_scope <> new.content_scope
     or v_cat_school is distinct from new.school_id then
    raise exception 'Question category must match question content scope' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists builder_question_category_scope_trg on k53_app.builder_questions;
create trigger builder_question_category_scope_trg
before insert or update of category_id, content_scope, school_id
on k53_app.builder_questions
for each row execute function k53_app.enforce_question_category_scope();

comment on column k53_app.builder_tests.content_scope is
  'Explicit platform-shared vs school-owned content boundary. API must additionally enforce actor permissions.';
comment on column k53_app.builder_questions.source_reference is
  'Non-secret source/import reference for content traceability; do not store bearer tokens or private URLs.';

commit;
