-- Keep school-admin elevation under Ekhaya platform control.
-- School owners/managers may manage existing team membership, but cannot grant
-- the school_admin role to another account. Platform administrators retain control.
begin;

drop policy if exists school_memberships_update_manager on public.school_memberships;
create policy school_memberships_update_manager on public.school_memberships
for update to authenticated
using (
 private.is_platform_admin()
 or (
  private.can_manage_school(school_id)
  and user_id <> (select auth.uid())
  and role <> 'school_owner'
 )
)
with check (
 private.is_platform_admin()
 or (
  private.can_manage_school(school_id)
  and user_id <> (select auth.uid())
  and role in ('instructor','learner')
 )
);

commit;
