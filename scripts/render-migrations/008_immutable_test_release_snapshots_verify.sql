-- Render K53 migration 008 verification (read-only).
do $$
begin
  if not exists (select 1 from information_schema.tables where table_schema='k53_app' and table_name='builder_test_releases') then raise exception 'builder_test_releases missing'; end if;
  if not exists (select 1 from information_schema.tables where table_schema='k53_app' and table_name='builder_test_release_questions') then raise exception 'builder_test_release_questions missing'; end if;
  if not exists (select 1 from information_schema.tables where table_schema='k53_app' and table_name='builder_test_release_options') then raise exception 'builder_test_release_options missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='builder_release_question_snapshot_lock_trg' and not tgisinternal) then raise exception 'release question snapshot lock missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='builder_release_option_snapshot_lock_trg' and not tgisinternal) then raise exception 'release option snapshot lock missing'; end if;
  if not exists (select 1 from pg_trigger where tgname='builder_test_release_header_lock_trg' and not tgisinternal) then raise exception 'release header lock missing'; end if;
  raise notice 'Render K53 migration 008 verification passed; snapshot creation transaction, learner-safe projection and release assignment wiring require API contract tests.';
end $$;
