-- Grant the least-privilege table operations required by the school and instructor workspaces.
-- Row-level policies remain the authority for which assignments each user may see or change.
begin;

revoke all on table public.school_instructor_learners from public, anon, authenticated;
grant select, insert, delete on table public.school_instructor_learners to authenticated;

commit;
