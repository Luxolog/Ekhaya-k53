-- The learner workspace reads assigned tests; school managers create/remove assignments.
-- The existing RLS policies restrict reads to workspace members and writes to managers/admins.
begin;
revoke all on table public.school_test_templates from public, anon, authenticated;
grant select, insert, delete on table public.school_test_templates to authenticated;
commit;
