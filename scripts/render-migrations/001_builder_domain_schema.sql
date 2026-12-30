-- Render QA: isolated simple K53 builder domain schema.
-- This is NOT a full Supabase schema replay. Auth/RLS/Storage are replaced by
-- the Render API's server-side identity and authorization layer.
-- Apply only after the Render API auth contract is implemented and reviewed.
-- No data is copied by this migration.

begin;

create schema if not exists k53_app;

create table if not exists k53_app.builder_tests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  status text not null default 'draft' check (status in ('draft','completed')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status = 'completed' and completed_at is not null) or status = 'draft'
    and completed_at is null)
);

create table if not exists k53_app.builder_questions (
  id uuid primary key default gen_random_uuid(),
  prompt text not null check (length(trim(prompt)) > 0),
  image_path text,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists k53_app.builder_question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references k53_app.builder_questions(id) on delete cascade,
  option_key text not null,
  option_text text not null check (length(trim(option_text)) > 0),
  display_order integer not null check (display_order between 1 and 6),
  is_correct boolean not null default false,
  unique (question_id, display_order),
  unique (question_id, option_key)
);

create table if not exists k53_app.builder_test_questions (
  test_id uuid not null references k53_app.builder_tests(id) on delete cascade,
  question_id uuid not null references k53_app.builder_questions(id) on delete restrict,
  display_order integer not null check (display_order > 0),
  primary key (test_id, question_id),
  unique (test_id, display_order)
);

create index if not exists builder_tests_owner_created_idx
  on k53_app.builder_tests(created_by, created_at desc);
create index if not exists builder_questions_owner_created_idx
  on k53_app.builder_questions(created_by, created_at desc);
create index if not exists builder_question_options_question_idx
  on k53_app.builder_question_options(question_id, display_order);
create index if not exists builder_test_questions_order_idx
  on k53_app.builder_test_questions(test_id, display_order);

comment on schema k53_app is
  'Render-only K53 application domain. Access must be mediated by the server API; never grant client DB access.';
comment on column k53_app.builder_questions.image_path is
  'Opaque private-media object key. API must authorize media access; never store a public URL here.';

commit;
