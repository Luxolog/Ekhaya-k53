-- Render QA migration 005: enforce attempt and answer integrity at the database layer.
-- Apply only after 001-004. No data migration or production changes.

begin;

-- An assignment may have only one resumable attempt. Submitted/abandoned attempts
-- remain available in history and a later retry can start after the active one closes.
create unique index if not exists learner_attempts_one_active_per_assignment_idx
  on k53_app.learner_test_attempts(assignment_id)
  where status = 'in_progress';

-- Ensure the attempt's school, learner and test are exactly the assignment's tuple.
create or replace function k53_app.enforce_attempt_assignment_context()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_school uuid; v_learner uuid; v_test uuid;
begin
  select school_id, learner_user_id, test_id
    into v_school, v_learner, v_test
    from k53_app.learner_test_assignments
    where id = new.assignment_id;
  if not found or v_school is distinct from new.school_id or v_learner is distinct from new.learner_user_id or v_test is distinct from new.test_id then
    raise exception 'Attempt context must match its learner assignment' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_attempt_assignment_context_trg on k53_app.learner_test_attempts;
create trigger learner_attempt_assignment_context_trg
before insert or update of assignment_id, school_id, test_id, learner_user_id
on k53_app.learner_test_attempts
for each row execute function k53_app.enforce_attempt_assignment_context();

-- Answers must select an option belonging to the question being answered.
create or replace function k53_app.enforce_answer_option_question()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if not exists (
    select 1 from k53_app.builder_question_options o
    where o.id = new.selected_option_id and o.question_id = new.question_id
  ) then
    raise exception 'Selected option must belong to answer question' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_answer_option_question_trg on k53_app.learner_test_answers;
create trigger learner_answer_option_question_trg
before insert or update of question_id, selected_option_id
on k53_app.learner_test_answers
for each row execute function k53_app.enforce_answer_option_question();

commit;
