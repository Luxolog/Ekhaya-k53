-- Render K53 migration 009: bind school assignments and learner attempts to
-- immutable published release IDs. QA branch only; no production data migration.
-- Existing assignments retain test_id for compatibility but are not learner-ready
-- until an explicit release_id is set and verified by the API.

begin;

alter table k53_app.learner_test_assignments
  add column if not exists release_id uuid references k53_app.builder_test_releases(id) on delete restrict;

alter table k53_app.learner_test_attempts
  add column if not exists release_id uuid references k53_app.builder_test_releases(id) on delete restrict;

-- Prevent assignments from referencing a release of a different builder test,
-- or a retired release. API still validates school ownership and learner status.
create or replace function k53_app.enforce_assignment_release_binding()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_release_test uuid; v_release_status text;
begin
  if new.release_id is null then
    raise exception 'Learner assignment must reference a published test release' using errcode = '23514';
  end if;
  select test_id, release_status into v_release_test, v_release_status
    from k53_app.builder_test_releases where id = new.release_id;
  if not found then
    raise exception 'Test release does not exist' using errcode = '23503';
  end if;
  if v_release_test is distinct from new.test_id then
    raise exception 'Assignment test_id must match its release test_id' using errcode = '23514';
  end if;
  if v_release_status <> 'published' then
    raise exception 'New assignments require a currently published release' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_assignment_release_binding_trg on k53_app.learner_test_assignments;
create trigger learner_assignment_release_binding_trg
before insert or update of release_id, test_id
on k53_app.learner_test_assignments
for each row execute function k53_app.enforce_assignment_release_binding();

-- Attempts must match their assignment's school, learner, test and pinned release.
create or replace function k53_app.enforce_attempt_release_binding()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare
  v_assignment_school uuid;
  v_assignment_learner uuid;
  v_assignment_test uuid;
  v_assignment_release uuid;
  v_release_test uuid;
begin
  select school_id, learner_user_id, test_id, release_id
    into v_assignment_school, v_assignment_learner, v_assignment_test, v_assignment_release
    from k53_app.learner_test_assignments where id = new.assignment_id;
  if not found then
    raise exception 'Assignment does not exist' using errcode = '23503';
  end if;
  if new.school_id is distinct from v_assignment_school
     or new.learner_user_id is distinct from v_assignment_learner
     or new.test_id is distinct from v_assignment_test
     or new.release_id is distinct from v_assignment_release then
    raise exception 'Attempt must match assignment school, learner, test and release' using errcode = '23514';
  end if;
  select test_id into v_release_test
    from k53_app.builder_test_releases where id = new.release_id;
  if not found or v_release_test is null or v_release_test is distinct from new.test_id then
    raise exception 'Attempt release must exist and match test' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_attempt_release_binding_trg on k53_app.learner_test_attempts;
create trigger learner_attempt_release_binding_trg
before insert or update of assignment_id, school_id, learner_user_id, test_id, release_id
on k53_app.learner_test_attempts
for each row execute function k53_app.enforce_attempt_release_binding();

-- Learner answer rows now point to the immutable release question/option IDs.
-- Legacy source-question/option columns remain temporarily for compatibility;
-- new release-aware API writes must supply release IDs and validate option ownership.
alter table k53_app.learner_test_answers
  add column if not exists release_question_id uuid references k53_app.builder_test_release_questions(id) on delete restrict,
  add column if not exists release_option_id uuid references k53_app.builder_test_release_options(id) on delete restrict;

create or replace function k53_app.enforce_release_answer_ownership()
returns trigger language plpgsql set search_path = pg_catalog, k53_app
as $$
declare v_attempt_release uuid; v_question_release uuid; v_option_question uuid;
begin
  if new.release_question_id is null or new.release_option_id is null then
    raise exception 'Release-aware learner answers require release question and option IDs' using errcode = '23514';
  end if;
  select release_id into v_attempt_release
    from k53_app.learner_test_attempts where id = new.attempt_id;
  if not found then
    raise exception 'Attempt does not exist' using errcode = '23503';
  end if;
  select release_id into v_question_release
    from k53_app.builder_test_release_questions where id = new.release_question_id;
  if not found then
    raise exception 'Release question does not exist' using errcode = '23503';
  end if;
  select release_question_id into v_option_question
    from k53_app.builder_test_release_options where id = new.release_option_id;
  if not found then
    raise exception 'Release option does not exist' using errcode = '23503';
  end if;
  if v_attempt_release is distinct from v_question_release
     or v_option_question is distinct from new.release_question_id then
    raise exception 'Answer question and option must belong to the attempt release' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists learner_answer_release_ownership_trg on k53_app.learner_test_answers;
create trigger learner_answer_release_ownership_trg
before insert or update of attempt_id, release_question_id, release_option_id
on k53_app.learner_test_answers
for each row execute function k53_app.enforce_release_answer_ownership();

create index if not exists learner_assignments_release_idx
  on k53_app.learner_test_assignments(release_id, status, assigned_at desc);
create index if not exists learner_attempts_release_history_idx
  on k53_app.learner_test_attempts(release_id, learner_user_id, started_at desc);

comment on column k53_app.learner_test_assignments.release_id is
  'Pinned immutable published release delivered to this learner; assignment test_id must match release test_id.';
comment on column k53_app.learner_test_attempts.release_id is
  'Release pinned at attempt start; must equal assignment release_id for reproducible scoring and history.';
comment on column k53_app.learner_test_answers.release_question_id is
  'Immutable release question answered; source builder question IDs are not learner attempt identity.';
comment on column k53_app.learner_test_answers.release_option_id is
  'Immutable release option selected; learner delivery must never reveal the is_correct answer key.';

-- Keep legacy builder references nullable: release-aware learner answers are keyed
-- only by immutable release question/option IDs, not mutable source rows.
alter table k53_app.learner_test_answers
  alter column question_id drop not null,
  alter column selected_option_id drop not null;

commit;
