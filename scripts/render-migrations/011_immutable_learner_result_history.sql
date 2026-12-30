-- Render K53 migration 011: immutable learner result history snapshots.
-- QA branch only. Results are inserted automatically on trusted submission;
-- direct client result writes are blocked by the trigger contract.

begin;

create table if not exists k53_app.learner_test_attempt_results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references k53_app.learner_test_attempts(id) on delete restrict,
  assignment_id uuid not null references k53_app.learner_test_assignments(id) on delete restrict,
  school_id uuid not null references k53_app.schools(id) on delete restrict,
  learner_user_id uuid not null references k53_app.users(id) on delete restrict,
  test_id uuid not null references k53_app.builder_tests(id) on delete restrict,
  release_id uuid not null references k53_app.builder_test_releases(id) on delete restrict,
  release_number integer not null check (release_number > 0),
  test_title_snapshot text not null check (length(trim(test_title_snapshot)) > 0),
  correct_count integer not null check (correct_count >= 0),
  total_count integer not null check (total_count between 1 and 70),
  score_percent numeric(5,2) not null check (score_percent between 0 and 100),
  pass_mark_percent numeric(5,2) not null check (pass_mark_percent between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  check (correct_count <= total_count),
  check (score_percent = round((correct_count::numeric / total_count::numeric) * 100, 2)),
  check (passed = (score_percent >= pass_mark_percent))
);

create index if not exists learner_attempt_results_school_history_idx
  on k53_app.learner_test_attempt_results(school_id, submitted_at desc);
create index if not exists learner_attempt_results_learner_history_idx
  on k53_app.learner_test_attempt_results(learner_user_id, submitted_at desc);
create index if not exists learner_attempt_results_test_history_idx
  on k53_app.learner_test_attempt_results(test_id, submitted_at desc);

create or replace function k53_app.capture_submitted_attempt_result()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare
  v_release k53_app.builder_test_releases%rowtype;
begin
  if old.status <> 'in_progress' or new.status <> 'submitted' then
    return new;
  end if;
  select * into v_release
    from k53_app.builder_test_releases
    where id = new.release_id;
  if not found then
    raise exception 'Submitted attempt release is missing' using errcode = '23514';
  end if;
  if new.total_count <> v_release.question_count
     or new.score_percent <> round((new.correct_count::numeric / new.total_count::numeric) * 100, 2)
     or new.correct_count > new.total_count
     or new.correct_count <> (
       select count(*)
         from k53_app.learner_test_answers a
         join k53_app.builder_test_release_questions q
           on q.id = a.release_question_id and q.release_id = new.release_id
         join k53_app.builder_test_release_options o
           on o.id = a.release_option_id and o.release_question_id = q.id and o.is_correct
        where a.attempt_id = new.id
     )
     or (select count(*) from k53_app.learner_test_answers a
          join k53_app.builder_test_release_questions q
            on q.id = a.release_question_id and q.release_id = new.release_id
         where a.attempt_id = new.id) <> new.total_count then
    raise exception 'Submitted attempt score or answer completeness does not match its pinned release' using errcode = '23514';
  end if;
  insert into k53_app.learner_test_attempt_results (
    attempt_id, assignment_id, school_id, learner_user_id, test_id, release_id,
    release_number, test_title_snapshot, correct_count, total_count, score_percent,
    pass_mark_percent, passed, submitted_at
  ) values (
    new.id, new.assignment_id, new.school_id, new.learner_user_id, new.test_id, new.release_id,
    v_release.release_number, v_release.title_snapshot, new.correct_count, new.total_count,
    new.score_percent, v_release.pass_mark_percent,
    new.score_percent >= v_release.pass_mark_percent, new.submitted_at
  );
  return new;
end;
$$;

drop trigger if exists learner_attempt_result_history_capture_trg on k53_app.learner_test_attempts;
create trigger learner_attempt_result_history_capture_trg
after update of status on k53_app.learner_test_attempts
for each row execute function k53_app.capture_submitted_attempt_result();

create or replace function k53_app.prevent_attempt_result_history_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Learner result history is immutable' using errcode = '23514';
  end if;
  if not exists (
    select 1 from k53_app.learner_test_attempts a
    where a.id = new.attempt_id and a.status = 'submitted'
      and a.assignment_id = new.assignment_id and a.school_id = new.school_id
      and a.learner_user_id = new.learner_user_id and a.test_id = new.test_id
      and a.release_id = new.release_id and a.correct_count = new.correct_count
      and a.total_count = new.total_count and a.score_percent = new.score_percent
      and a.submitted_at = new.submitted_at
  ) then
    raise exception 'Result history must match a submitted attempt' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_attempt_result_history_immutable_trg on k53_app.learner_test_attempt_results;
create trigger learner_attempt_result_history_immutable_trg
before insert or update or delete on k53_app.learner_test_attempt_results
for each row execute function k53_app.prevent_attempt_result_history_mutation();

comment on table k53_app.learner_test_attempt_results is
  'Immutable submitted result snapshot with title, release, pass-mark and outcome for durable learner and school history. Inserted only by attempt submission transition.';

commit;
