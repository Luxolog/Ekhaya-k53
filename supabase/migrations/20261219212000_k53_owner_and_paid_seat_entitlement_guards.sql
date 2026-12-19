-- Protect the single school-owner record and paid instructor seat entitlements.
begin;

create or replace function private.enforce_k53_school_role_caps()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_paid integer;
  v_instructors integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.school_id::text, 5301));

  select owner_user_id, paid_instructor_seats
    into v_owner, v_paid
  from public.schools where id = new.school_id for update;

  if new.role = 'school_owner' then
    if new.user_id <> v_owner or new.status <> 'active' then
      raise exception 'Each school must retain exactly one active owner: the registered school owner.';
    end if;
    return new;
  end if;

  if new.status not in ('active','invited') or new.role <> 'instructor' then
    return new;
  end if;

  select count(*) into v_instructors
  from public.school_memberships m
  where m.school_id = new.school_id
    and m.role = 'instructor'
    and m.status in ('active','invited')
    and m.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

  if v_instructors >= 2 + coalesce(v_paid,0) then
    raise exception 'Instructor limit reached. The school includes 2 instructors; additional seats require confirmed R99 seat entitlement.';
  end if;
  return new;
end;
$$;

create or replace function private.k53_guard_paid_instructor_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.paid_instructor_seats is distinct from old.paid_instructor_seats
     and coalesce((select auth.role()),'') <> 'service_role'
     and not private.is_platform_admin() then
    raise exception 'Paid instructor seats can only be updated by verified billing service or Ekhaya platform administration.';
  end if;
  return new;
end;
$$;

drop trigger if exists k53_paid_seat_entitlement_guard on public.schools;
create trigger k53_paid_seat_entitlement_guard
before update of paid_instructor_seats on public.schools
for each row execute function private.k53_guard_paid_instructor_seats();

revoke all on function private.k53_guard_paid_instructor_seats() from public, anon, authenticated;

commit;
