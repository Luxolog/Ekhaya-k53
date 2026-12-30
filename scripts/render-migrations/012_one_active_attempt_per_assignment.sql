-- Render K53 migration 012: enforce one in-progress attempt per assignment.
-- QA branch only. This closes the concurrent-start race that application
-- locking alone cannot prevent when no attempt row exists yet.
-- Apply only after reviewed Render schema parity and duplicate-attempt preflight.

begin;

do $$
begin
  if exists (
    select assignment_id
      from k53_app.learner_test_attempts
     where status = 'in_progress'
     group by assignment_id
    having count(*) > 1
  ) then
    raise exception 'Cannot enforce one active attempt: duplicate in-progress attempts exist; reconcile them first'
      using errcode = '23514';
  end if;
end;
$$;

create unique index if not exists learner_attempt_one_in_progress_per_assignment_uq
  on k53_app.learner_test_attempts (assignment_id)
  where status = 'in_progress';

comment on index k53_app.learner_attempt_one_in_progress_per_assignment_uq is
  'Enforces at most one active learner attempt per assignment, including concurrent start requests.';

commit;
