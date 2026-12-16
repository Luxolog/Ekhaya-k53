-- Correct answers must never be exposed through learner-facing Data API queries.
begin;
create table if not exists private.question_answer_keys (
  question_id uuid not null,
  option_id uuid not null,
  is_correct boolean not null,
  created_at timestamptz not null default now(),
  primary key (question_id, option_id),
  foreign key (question_id, option_id)
    references public.question_options(question_id, id) on delete cascade
);
alter table private.question_answer_keys enable row level security;
revoke all on private.question_answer_keys from public, anon, authenticated;
grant all on private.question_answer_keys to service_role;
alter table public.question_options drop column if exists is_correct;
commit;