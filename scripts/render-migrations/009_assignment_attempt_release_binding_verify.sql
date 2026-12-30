-- Render K53 migration 009 verification (read-only).
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='learner_test_assignments' and column_name='release_id') then raise exception 'assignment release_id missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='learner_test_attempts' and column_name='release_id') then raise exception 'attempt release_id missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='learner_test_answers' and column_name='release_question_id') then raise exception 'answer release_question_id missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='learner_test_answers' and column_name='release_option_id') then raise exception 'answer release_option_id missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='learner_assignment_release_binding_trg' and not tgisinternal) then raise exception 'assignment release binding trigger missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='learner_attempt_release_binding_trg' and not tgisinternal) then raise exception 'attempt release binding trigger missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='learner_answer_release_ownership_trg' and not tgisinternal) then raise exception 'answer release ownership trigger missing'; end if;
  raise notice 'Render K53 migration 009 verification passed; historical assignment backfill and learner API/scoring cutover require separately reviewed migration contracts.';
end $$;
