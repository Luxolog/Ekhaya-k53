-- Render K53 migration 007 verification (read-only).
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='builder_tests' and column_name='content_scope') then raise exception 'builder_tests.content_scope missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='k53_app' and table_name='builder_questions' and column_name='category_id') then raise exception 'builder_questions.category_id missing'; end if;
  if not exists (select 1 from information_schema.tables where table_schema='k53_app' and table_name='question_categories') then raise exception 'question_categories missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='builder_test_question_content_scope_trg' and not tgisinternal) then raise exception 'test/question scope trigger missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='builder_question_category_scope_trg' and not tgisinternal) then raise exception 'category scope trigger missing'; end if;
  raise notice 'Render K53 migration 007 verification passed; API authorization and tenant policy still require contract tests.';
end $$;
