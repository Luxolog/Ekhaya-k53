begin;

-- Enforce the school team-size rules at the database boundary so direct
-- inserts/RPCs cannot bypass the dashboard invitation controls.
create unique index if not exists k53_one_owner_per_school
  on public.school_memberships(school_id)
  where role = 'school_owner';

create or replace function private.k53_enforce_school_role_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_role text;
  v_status text;
  v_existing_count integer;
begin
  v_school_id := new.school_id;
  v_role := new.role;
  v_status := new.status;

  -- Serialize role-limit checks by school to avoid concurrent invite races.
  perform 1 from public.schools where id = v_school_id for update;
  if not found then
    raise exception 'School does not exist' using errcode = '23503';
  end if;

  if v_role = 'school_owner' then
    if exists (
      select 1 from public.school_memberships m
      where m.school_id = v_school_id
        and m.role = 'school_owner'
        and (tg_op = 'INSERT' or m.id <> new.id)
    ) then
      raise exception 'A school can have only one owner' using errcode = '23505';
    end if;
  end if;

  if v_role = 'instructor' and v_status in ('active','invited') then
    select count(*) into v_existing_count
    from public.school_memberships m
    where m.school_id = v_school_id
      and m.role = 'instructor'
      and m.status in ('active','invited')
      and (tg_op = 'INSERT' or m.id <> new.id);

    if v_existing_count >= 2 then
      raise exception 'A school can have at most two active or invited instructors' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists k53_school_role_limits on public.school_memberships;
create trigger k53_school_role_limits
before insert or update of school_id, role, status
on public.school_memberships
for each row execute function private.k53_enforce_school_role_limits();

revoke all on function private.k53_enforce_school_role_limits() from public, anon, authenticated;

commit;
