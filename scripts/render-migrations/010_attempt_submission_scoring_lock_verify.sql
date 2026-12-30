-- Read-only migration 010 verifier.
do $$
begin
 if not exists(select 1 from pg_trigger where tgname='learner_answer_submission_lock_trg' and not tgisinternal) then raise exception 'answer lock trigger missing'; end if;
 if not exists(select 1 from pg_trigger where tgname='learner_attempt_result_guard_trg' and not tgisinternal) then raise exception 'attempt result guard missing'; end if;
 if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='k53_app' and p.proname='submit_learner_test_attempt' and p.prosecdef) then raise exception 'trusted submission routine missing'; end if;
 raise notice 'Migration 010 submission/result integrity verified. Authenticated API ownership wrapper and execution grant review remain required.';
end $$;
