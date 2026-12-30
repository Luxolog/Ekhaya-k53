begin;

-- Render QA only. Apply after 001_builder_domain_schema.sql and 002_identity_school_sessions.sql.
-- This file creates assignment records; it does not copy production data.
create table if not exists k53_app.learner_test_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references k53_app.schools(id) on delete restrict,
  learner_user_id uuid not null references k53_app.users(id) on delete restrict,
  test_id uuid not null references k53_app.builder_tests(id) on delete restrict,
  assigned_by uuid not null references k53_app.users(id) on delete restrict,
  status text not null default 'assigned' check (status in ('assigned','started','completed','withdrawn')),
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, learner_user_id, test_id)
);
create index if not exists learner_test_assignments_learner_idx
  on k53_app.learner_test_assignments (learner_user_id, status, assigned_at desc);
create index if not exists learner_test_assignments_school_idx
  on k53_app.learner_test_assignments (school_id, status, assigned_at desc);
create index if not exists learner_test_assignments_test_idx
  on k53_app.learner_test_assignments (test_id, status);

commit;
