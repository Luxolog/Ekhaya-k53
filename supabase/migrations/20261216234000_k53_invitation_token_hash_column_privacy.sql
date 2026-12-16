-- School managers need invitation status, not the stored token verifier.
-- All invitation creation/acceptance/revocation writes remain service-role-only in the Edge Function.
begin;
revoke all on table public.school_invitations from public, anon, authenticated;
grant select (id, school_id, email, role, status, expires_at, created_at)
  on table public.school_invitations to authenticated;
commit;
