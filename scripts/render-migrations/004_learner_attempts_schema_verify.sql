select
  to_regclass('k53_app.learner_test_attempts') as learner_test_attempts,
  to_regclass('k53_app.learner_test_answers') as learner_test_answers,
  (select count(*) from pg_indexes
    where schemaname = 'k53_app' and tablename in ('learner_test_attempts','learner_test_answers')) as index_count,
  (select count(*) from information_schema.table_constraints
    where table_schema = 'k53_app' and table_name in ('learner_test_attempts','learner_test_answers')
      and constraint_type in ('FOREIGN KEY','UNIQUE','CHECK','PRIMARY KEY')) as constraint_count;
