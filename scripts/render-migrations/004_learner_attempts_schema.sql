begin;

-- Render QA only. Apply after builder and identity schema plus learner assignment schema.
create table if not exists k53_app.learner_test_attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references k53_app.learner_test_assignments(id) on delete restrict,
  school_id uuid not null references k53_app.schools(id) on delete restrict,
  test_id uuid not null references k53_app.builder_tests(id) on delete restrict,
  learner_user_id uuid not null references k53_app.users(id) on delete restrict,
  status text not null default 'in_progress' check (status in ('in_progress','submitted','abandoned')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  correct_count integer check (correct_count is null or correct_count >= 0),
  total_count integer check (total_count is null or total_count between 1 and 70),
  score_percent numeric(5,2) check (score_percent is null or score_percent between 0 and 100),
  check ((status = 'submitted' and submitted_at is not null and total_count is not null)
      or status <> 'submitted')
);
create index if not exists learner_test_attempts_user_history_idx
  on k53_app.learner_test_attempts (learner_user_id, started_at desc);
create index if not exists learner_test_attempts_assignment_status_idx
  on k53_app.learner_test_attempts (assignment_id, status, started_at desc);
create table if not exists k53_app.learner_test_answers (
  attempt_id uuid not null references k53_app.learner_test_attempts(id) on delete restrict,
  question_id uuid not null references k53_app.builder_questions(id) on delete restrict,
  selected_option_id uuid not null references k53_app.builder_question_options(id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);
create index if not exists learner_test_answers_option_idx
  on k53_app.learner_test_answers (selected_option_id);

commit;
