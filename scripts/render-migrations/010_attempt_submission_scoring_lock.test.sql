-- Source contract: scoring must count only answer rows for the attempt being submitted.
-- Run alongside the Render QA migration contract suite; never against Supabase/production.
do $$
declare v_definition text;
begin
  select pg_get_functiondef('k53_app.submit_learner_test_attempt(uuid)'::regprocedure)
    into v_definition;
  if v_definition not ilike '%where a.attempt_id = v_attempt.id%' then
    raise exception 'submission scoring must be scoped to the current attempt';
  end if;
end;
$$;
