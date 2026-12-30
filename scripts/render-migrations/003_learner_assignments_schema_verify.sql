select
  to_regclass('k53_app.learner_test_assignments') as learner_test_assignments,
  (select count(*) from pg_indexes
    where schemaname = 'k53_app' and tablename = 'learner_test_assignments') as index_count,
  (select count(*) from information_schema.table_constraints
    where table_schema = 'k53_app' and table_name = 'learner_test_assignments'
      and constraint_type in ('FOREIGN KEY','UNIQUE','CHECK','PRIMARY KEY')) as constraint_count;
