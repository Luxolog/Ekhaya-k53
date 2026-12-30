-- Render QA database contract: result snapshot must match the exact attempt answers.
-- Run only after migration 011 is installed in the isolated Render QA database.
do $$
declare v_definition text;
begin
  select pg_get_functiondef('k53_app.capture_submitted_attempt_result()'::regprocedure)
    into v_definition;
  if v_definition not ilike '%where a.attempt_id = new.id%' then
    raise exception 'result snapshot validation must scope answer rows to submitted attempt';
  end if;
  if v_definition not ilike '%new.correct_count <>%' then
    raise exception 'result snapshot must independently verify correct answer count';
  end if;
  if v_definition not ilike '%new.total_count then%' then
    raise exception 'result snapshot must independently verify complete answer count';
  end if;
end;
$$;
