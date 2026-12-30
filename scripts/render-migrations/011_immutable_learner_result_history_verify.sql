-- Read-only verification for Render K53 migration 011.
select to_regclass('k53_app.learner_test_attempt_results') as result_history_table;
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema='k53_app' and table_name='learner_test_attempt_results'
order by ordinal_position;
select indexname, indexdef
from pg_indexes
where schemaname='k53_app' and tablename='learner_test_attempt_results'
order by indexname;
select trigger_name, event_manipulation, action_timing
from information_schema.triggers
where event_object_schema='k53_app'
  and event_object_table in ('learner_test_attempts','learner_test_attempt_results')
  and trigger_name like '%result%history%'
order by event_object_table, trigger_name;
select routine_name, routine_type
from information_schema.routines
where routine_schema='k53_app'
  and routine_name in ('capture_submitted_attempt_result','prevent_attempt_result_history_mutation');
