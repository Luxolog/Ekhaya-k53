-- Learner dashboard login/activity history, school scoped and private to the learner + authorized school staff.
create table if not exists public.learner_activity_events (
  id uuid primary key default gen_random_uuid(),
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  event_type text not null check (event_type in ('login','dashboard_open','test_started','test_submitted','manual_open','chapter_completed')),
  event_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists learner_activity_events_school_learner_time_idx
  on public.learner_activity_events(school_id, learner_user_id, event_at desc);
create index if not exists learner_activity_events_learner_time_idx
  on public.learner_activity_events(learner_user_id, event_at desc);

alter table public.learner_activity_events enable row level security;
drop policy if exists learner_activity_events_own_read on public.learner_activity_events;
create policy learner_activity_events_own_read on public.learner_activity_events
  for select to authenticated using (learner_user_id=(select auth.uid()));
drop policy if exists learner_activity_events_school_staff_read on public.learner_activity_events;
create policy learner_activity_events_school_staff_read on public.learner_activity_events
  for select to authenticated using (
    school_id is not null and exists (
      select 1 from public.school_memberships sm
      where sm.school_id=learner_activity_events.school_id
        and sm.user_id=(select auth.uid())
        and sm.role in ('school_owner','school_admin','instructor')
        and sm.status='active'
    )
  );
revoke all on public.learner_activity_events from anon, authenticated;
grant select on public.learner_activity_events to authenticated;

create or replace function public.k53_record_learner_login(p_school_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare v_user uuid:=auth.uid(); v_event uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_school_id is not null and not exists (
    select 1 from public.school_memberships sm
    join public.schools s on s.id=sm.school_id
    where sm.school_id=p_school_id and sm.user_id=v_user
      and sm.role='learner' and sm.status='active' and s.status='active'
  ) then raise exception 'Active learner membership in this school is required'; end if;
  insert into public.learner_activity_events(learner_user_id,school_id,event_type,metadata)
  values(v_user,p_school_id,'login',jsonb_build_object('source','learner_dashboard'))
  returning id into v_event;
  return v_event;
end;
$$;
revoke all on function public.k53_record_learner_login(uuid) from public, anon;
grant execute on function public.k53_record_learner_login(uuid) to authenticated;
