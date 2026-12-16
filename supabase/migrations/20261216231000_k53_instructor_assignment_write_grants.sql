-- Authenticated school managers use the assignment workspace to add/remove instructor-to-learner links.
-- The existing SELECT grant is retained in 20261216230000; RLS remains the row-level authority.
begin;
grant insert, delete on table public.school_instructor_learners to authenticated;
commit;
