-- Enforce school owner/instructor limits, paid extra instructor seats, and instructor access hours.
begin;

alter table public.schools
  add column if not exists instructor_cutoff_enabled boolean not null default false,
  add column if not exists instructor_cutoff_time time not null default '17:00',
  add column if not exists paid_instructor_seats integer not null default 0 check (paid_instructor_seats >= 0),
  add column if not exists instructor_seat_price_cents integer not null default 9900 check (instructor_seat_price_cents = 9900);

-- Role caps are serialized per school to prevent concurrent invitation/role-change races.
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
  if new.status not in ('active','invited') or new.role not in ('school_owner','instructor') then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.school_id::text, 5301));

  select owner_user_id, paid_instructor_seats
    into v_owner, v_paid
  from public.schools where id = new.school_id for update;

  if new.role = 'school_owner' and new.user_id <> v_owner then
    raise exception 'A school can have only its registered owner. Owner role changes require platform administration.';
  end if;

  if new.role = 'instructor' then
    select count(*) into v_instructors
    from public.school_memberships m
    where m.school_id = new.school_id
      and m.role = 'instructor'
      and m.status in ('active','invited')
      and m.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_instructors >= 2 + coalesce(v_paid,0) then
      raise exception 'Instructor limit reached. The school includes 2 instructors; additional seats require confirmed R99 seat entitlement.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists k53_school_role_caps on public.school_memberships;
create trigger k53_school_role_caps
before insert or update of role,status,school_id,user_id on public.school_memberships
for each row execute function private.enforce_k53_school_role_caps();

-- Owner-managed hours are enforced at the database RLS layer, not only in the UI.
create or replace function private.k53_instructor_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1
    from public.school_memberships m
    join public.schools s on s.id = m.school_id
    where m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = 'instructor'
      and s.instructor_cutoff_enabled
      and ((pg_catalog.now() at time zone 'Africa/Johannesburg')::time >= s.instructor_cutoff_time)
  );
$$;

revoke all on function private.k53_instructor_access_allowed() from public, anon;
grant execute on function private.k53_instructor_access_allowed() to authenticated;

-- Restrictive policies combine with existing tenant policies and block instructors
-- from data access after the configured local cut-off. Owners and learners are unaffected.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','schools','school_memberships','school_invitations',
    'school_domains','school_test_templates','school_instructor_learners',
    'content_categories','content_versions','questions','question_options',
    'question_media','test_templates','test_template_questions',
    'learner_entitlements','test_sessions','test_answers','test_submissions',
    'test_usage_events','platform_audit_events','visual_lessons'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists k53_instructor_cutoff_guard on public.%I',t);
      execute format('create policy k53_instructor_cutoff_guard on public.%I as restrictive for all to authenticated using (private.k53_instructor_access_allowed()) with check (private.k53_instructor_access_allowed())',t);
    end if;
  end loop;
end $$;

commit;
