-- Restore authenticated PostgREST table privileges for school domain management.
-- RLS policies in the original white-label migration remain the row-level security boundary.
begin;
grant select, insert, update, delete on table public.school_domains to authenticated;
commit;
