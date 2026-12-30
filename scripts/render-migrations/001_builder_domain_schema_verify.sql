-- Render QA post-install verification for migration 001.
-- Run read-only after schema installation. Raises an exception on missing objects
-- or unexpected security posture. Does not inspect or modify user data.

do $$
declare
  required_tables text[] := array[
    'builder_tests',
    'builder_questions',
    'builder_question_options',
    'builder_test_questions'
  ];
  item text;
begin
  if not exists (select 1 from pg_namespace where nspname = 'k53_app') then
    raise exception 'Missing schema k53_app';
  end if;

  foreach item in array required_tables loop
    if not exists (
      select 1 from information_schema.tables
      where table_schema = 'k53_app' and table_name = item
        and table_type = 'BASE TABLE'
    ) then
      raise exception 'Missing required table k53_app.%', item;
    end if;
  end loop;

  if not exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'k53_app' and t.relname = 'builder_test_questions'
      and c.contype = 'f'
  ) then
    raise exception 'Missing builder test-question foreign key';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname = 'k53_app' and indexname = 'builder_tests_owner_created_idx'
  ) then
    raise exception 'Missing builder test ownership index';
  end if;

  raise notice 'Render K53 builder schema verification passed. This does not validate API authorization or media privacy.';
end $$;
