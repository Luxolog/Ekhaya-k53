-- Render K53 migration 010: server-derived attempt submission and score freeze.
-- QA schema only. Learner/client payloads never supply correctness, score, or pass state.

begin;

create or replace function k53_app.prevent_submitted_answer_mutation()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_status text;
begin
  select status into v_status from k53_app.learner_test_attempts where id = coalesce(new.attempt_id, old.attempt_id);
  if v_status is distinct from 'in_progress' then
    raise exception 'Answers can only be changed while an attempt is in progress' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists learner_answer_submission_lock_trg on k53_app.learner_test_answers;
create trigger learner_answer_submission_lock_trg
before insert or update or delete on k53_app.learner_test_answers
for each row execute function k53_app.prevent_submitted_answer_mutation();

-- Release-question identity must be unique per attempt even while legacy source IDs remain.
create unique index if not exists learner_answers_one_release_question_per_attempt_uq
  on k53_app.learner_test_answers(attempt_id, release_question_id)
  where release_question_id is not null;

-- Protect all status and result fields from client-side score/status forgery.
create or replace function k53_app.guard_attempt_submission_result()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'in_progress' or new.submitted_at is not null
       or new.correct_count is not null or new.total_count is not null or new.score_percent is not null then
      raise exception 'New attempts must begin unscored and in progress' using errcode = '23514';
    end if;
    return new;
  end if;
  if old.status <> 'in_progress' then
    raise exception 'Closed attempts are immutable' using errcode = '23514';
  end if;
  if new.status = 'submitted' then
    if new.submitted_at is null or new.correct_count is null or new.total_count is null or new.score_percent is null then
      raise exception 'Submitted attempt requires server-derived result fields' using errcode = '23514';
    end if;
  elsif new.status = 'abandoned' then
    if new.submitted_at is not null or new.correct_count is not null or new.total_count is not null or new.score_percent is not null then
      raise exception 'Abandoned attempts cannot carry a submitted score' using errcode = '23514';
    end if;
  elsif new.status <> 'in_progress' then
    raise exception 'Unsupported attempt status transition' using errcode = '23514';
  end if;
  if new.id is distinct from old.id or new.assignment_id is distinct from old.assignment_id
     or new.school_id is distinct from old.school_id or new.test_id is distinct from old.test_id
     or new.learner_user_id is distinct from old.learner_user_id
     or new.release_id is distinct from old.release_id or new.started_at is distinct from old.started_at then
    raise exception 'Attempt identity and release binding are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_attempt_result_guard_trg on k53_app.learner_test_attempts;
create trigger learner_attempt_result_guard_trg
before insert or update on k53_app.learner_test_attempts
for each row execute function k53_app.guard_attempt_submission_result();

-- Server-only submission: validate complete release snapshot, derive score from
-- frozen answer key, and atomically close attempt. Client cannot pass a score.
create or replace function k53_app.submit_learner_test_attempt(p_attempt_id uuid)
returns table(attempt_id uuid, correct_count integer, total_count integer, score_percent numeric, passed boolean, submitted_at timestamptz)
language plpgsql security definer set search_path = pg_catalog, k53_app
as $$
declare
  v_attempt k53_app.learner_test_attempts%rowtype;
  v_release k53_app.builder_test_releases%rowtype;
  v_questions integer;
  v_answered integer;
  v_correct integer;
  v_score numeric(5,2);
  v_passed boolean;
  v_submitted timestamptz;
begin
  select * into v_attempt from k53_app.learner_test_attempts where id = p_attempt_id for update;
  if not found then raise exception 'Attempt not found' using errcode = '23503'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'Attempt is already closed' using errcode = '23514'; end if;
  if v_attempt.release_id is null then raise exception 'Attempt must be pinned to a published release' using errcode = '23514'; end if;
  select * into v_release from k53_app.builder_test_releases where id = v_attempt.release_id;
  if not found or v_release.test_id is distinct from v_attempt.test_id then raise exception 'Attempt release is invalid' using errcode = '23514'; end if;

  select count(*) into v_questions from k53_app.builder_test_release_questions where release_id = v_release.id;
  if v_questions <> v_release.question_count or v_questions not between 1 and 70 then
    raise exception 'Published release question count is inconsistent' using errcode = '23514';
  end if;
  select count(*) into v_answered from k53_app.learner_test_answers a
    join k53_app.builder_test_release_questions q on q.id = a.release_question_id
    where a.attempt_id = v_attempt.id and q.release_id = v_release.id;
  if v_answered <> v_questions then raise exception 'Every release question must be answered exactly once' using errcode = '23514'; end if;
  if exists (
    select 1 from k53_app.builder_test_release_questions q
    where q.release_id = v_release.id
      and (select count(*) from k53_app.builder_test_release_options o where o.release_question_id=q.id and o.is_correct)=0
  ) then raise exception 'Release contains a question without a correct answer key' using errcode = '23514'; end if;

  select count(*) into v_correct
    from k53_app.learner_test_answers a
    join k53_app.builder_test_release_questions q on q.id=a.release_question_id and q.release_id=v_release.id
    join k53_app.builder_test_release_options o on o.id=a.release_option_id and o.release_question_id=q.id and o.is_correct
    where a.attempt_id = v_attempt.id;
  v_score := round((v_correct::numeric / v_questions::numeric) * 100, 2);
  v_passed := v_score >= v_release.pass_mark_percent;
  v_submitted := clock_timestamp();

  update k53_app.learner_test_attempts
    set status='submitted', submitted_at=v_submitted, correct_count=v_correct,
        total_count=v_questions, score_percent=v_score
    where id=v_attempt.id;

  return query select v_attempt.id, v_correct, v_questions, v_score, v_passed, v_submitted;
end;
$$;

revoke all on function k53_app.submit_learner_test_attempt(uuid) from public;

comment on function k53_app.submit_learner_test_attempt(uuid) is
  'Trusted server submission routine; derives correctness and score from immutable release key, requires complete answers, and freezes attempt. Must be exposed only through authenticated API with learner/assignment ownership checks.';

commit;
