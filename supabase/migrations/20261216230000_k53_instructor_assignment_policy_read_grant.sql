-- The instructor-scope RLS policies query this table as the authenticated
-- caller. Grant SELECT so those policies can evaluate; the table's own RLS
-- remains the row-level gate for every returned row.
begin;
grant select on public.school_instructor_learners to authenticated;
commit;
