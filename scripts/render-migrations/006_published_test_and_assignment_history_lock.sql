-- Render QA migration 006: freeze published test content and preserve learner history.
-- Apply after 001-005. Render QA only; no data copied.

begin;

create or replace function k53_app.prevent_published_test_question_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_question uuid;
begin
  if tg_table_name = 'builder_questions' then
    if tg_op = 'DELETE' then v_question := old.id; else v_question := new.id; end if;
  else
    if tg_op = 'DELETE' then v_question := old.question_id; else v_question := new.question_id; end if;
  end if;
  if exists (
    select 1 from k53_app.builder_test_questions tq
    join k53_app.builder_tests t on t.id = tq.test_id
    where tq.question_id = v_question and t.status = 'completed'
  ) or (tg_table_name = 'builder_question_options' and tg_op = 'UPDATE' and exists (
    select 1 from k53_app.builder_test_questions tq
    join k53_app.builder_tests t on t.id = tq.test_id
    where tq.question_id = old.question_id and t.status = 'completed'
  )) then
    raise exception 'Question is used by a completed test and is immutable' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists builder_question_published_lock_trg on k53_app.builder_questions;
create trigger builder_question_published_lock_trg
before update or delete on k53_app.builder_questions
for each row execute function k53_app.prevent_published_test_question_mutation();

drop trigger if exists builder_option_published_lock_trg on k53_app.builder_question_options;
create trigger builder_option_published_lock_trg
before insert or update or delete on k53_app.builder_question_options
for each row execute function k53_app.prevent_published_test_question_mutation();

-- Prevent reactivating or changing an assignment after a learner has an attempt.
create or replace function k53_app.prevent_assignment_reset_after_attempt()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if exists (select 1 from k53_app.learner_test_attempts a where a.assignment_id = old.id)
     and (new.status <> old.status or new.learner_user_id <> old.learner_user_id
       or new.test_id <> old.test_id or new.school_id <> old.school_id) then
    raise exception 'Assignment with learner history cannot be reset or reassigned' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_assignment_history_lock_trg on k53_app.learner_test_assignments;
create trigger learner_assignment_history_lock_trg
before update on k53_app.learner_test_assignments
for each row execute function k53_app.prevent_assignment_reset_after_attempt();


-- Serialize assignment upserts against attempts/history. The assignment route
-- takes a SHARE lock on this row before checking learner/test and inserting.
-- Any assignment state change must wait for active attempt transactions and then
-- re-check history after the lock is held.
create or replace function k53_app.prevent_assignment_reset_after_attempt()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $
begin
  if exists (select 1 from k53_app.learner_test_attempts a where a.assignment_id = old.id)
     and (new.status <> old.status or new.learner_user_id <> old.learner_user_id
       or new.test_id <> old.test_id or new.school_id <> old.school_id) then
    raise exception 'Assignment with learner history cannot be reset or reassigned' using errcode = '23514';
  end if;
  return new;
end;
$;

-- Keep completed-test question membership/order immutable too; otherwise a link
-- could be removed and its source question edited after the test was published.
create or replace function k53_app.prevent_completed_test_link_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_test uuid;
begin
  if tg_op = 'DELETE' then v_test := old.test_id; else v_test := new.test_id; end if;
  -- Lock the parent test row so link edits serialize with completion, which
  -- takes the same row lock before validating and switching status to completed.
  perform 1 from k53_app.builder_tests where id = v_test for update;
  if tg_op = 'UPDATE' and old.test_id <> new.test_id then
    perform 1 from k53_app.builder_tests where id = old.test_id for update;
  end if;
  if exists (select 1 from k53_app.builder_tests t where t.id = v_test and t.status = 'completed')
     or (tg_op = 'UPDATE' and exists (
       select 1 from k53_app.builder_tests t where t.id = old.test_id and t.status = 'completed'
     )) then
    raise exception 'Question links in completed tests are immutable' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists builder_test_question_completed_lock_trg on k53_app.builder_test_questions;
create trigger builder_test_question_completed_lock_trg
before insert or update or delete on k53_app.builder_test_questions
for each row execute function k53_app.prevent_completed_test_link_mutation();

commit;
