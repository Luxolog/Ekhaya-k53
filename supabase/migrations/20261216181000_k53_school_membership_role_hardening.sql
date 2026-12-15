-- Prevent school owners/managers from self-activating schools or promoting accounts to owner.
begin;

-- School profile fields remain editable by school managers; status and ownership are platform-controlled.
revoke update on public.schools from authenticated;
grant update (name,slug,branding,contact_email,contact_phone,updated_at) on public.schools to authenticated;

create or replace function public.k53_admin_set_school_status(
 p_school_id uuid,
 p_status text
)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if p_status is null or p_status not in ('pending','active','suspended','closed') then
  raise exception 'Invalid school status';
 end if;
 update public.schools set status=p_status,updated_at=now() where id=p_school_id;
 if not found then raise exception 'School not found'; end if;
end;
$$;
revoke all on function public.k53_admin_set_school_status(uuid,text) from public,anon;
grant execute on function public.k53_admin_set_school_status(uuid,text) to authenticated;

-- Membership role/status changes cannot alter the owner's own role or create another owner.
revoke update on public.school_memberships from authenticated;
grant update (role,status) on public.school_memberships to authenticated;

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
  and role in ('school_admin','instructor','learner')
 )
);

commit;
