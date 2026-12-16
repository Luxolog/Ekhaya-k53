-- Read-only database contract checks for the installed K53 release.
-- Run after applying the approved migrations with:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_database_contracts.sql
-- This script does not create or modify data or schema objects.

do $$
declare
  v_create_template text;
  v_publish_template text;
  v_create_question text;
  v_review_question text;
begin
  select pg_get_functiondef(
    'public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[])'::regprocedure
  ) into v_create_template;

  select pg_get_functiondef(
    'public.k53_admin_publish_test_template(uuid)'::regprocedure
  ) into v_publish_template;

  select pg_get_functiondef(
    'public.k53_admin_create_question(uuid,uuid,text,text,text,jsonb)'::regprocedure
  ) into v_create_question;

  select pg_get_functiondef(
    'public.k53_admin_review_question(uuid,boolean)'::regprocedure
  ) into v_review_question;

  if v_create_template !~* 'cardinality\s*\(p_question_ids\)\s*<\s*1'
     or v_create_template !~* 'cardinality\s*\(p_question_ids\)\s*>\s*70' then
    raise exception 'FAIL: template creation must enforce 1–70 questions';
  end if;

  if v_publish_template !~* 'v_total\s*<\s*1'
     or v_publish_template !~* 'v_total\s*>\s*70' then
    raise exception 'FAIL: template publication must enforce 1–70 questions';
  end if;

  if v_create_question !~* 'v_correct\s*<>\s*1' then
    raise exception 'FAIL: manual question creation must require exactly one correct answer';
  end if;

  if v_review_question !~* 'v_key_count\s*<>\s*1' then
    raise exception 'FAIL: question approval must require exactly one verified answer key';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.question_media'::regclass
      and conname = 'question_media_question_option_fkey'
      and contype = 'f'
  ) then
    raise exception 'FAIL: question media must support its optional answer-option relationship';
  end if;

  raise notice 'PASS: K53 database contracts — authoring answer validation, approval gate, 1–70 test limits, and option-level media foreign key.';
end;
$$;
