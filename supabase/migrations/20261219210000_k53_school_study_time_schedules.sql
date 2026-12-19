-- School-managed learner study schedules and server-enforced daily study time.
-- Schedule is school-scoped, date-bounded, weekday-specific, and capped at 180 minutes/day.
begin;

create table if not exists public.school_learner_study_schedules (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 start_date date not null,
 end_date date not null,
 monday_minutes smallint not null default 0 check(monday_minutes between 0 and 180),
 tuesday_minutes smallint not null default 0 check(tuesday_minutes between 0 and 180),
 wednesday_minutes smallint not null default 0 check(wednesday_minutes between 0 and 180),
 thursday_minutes smallint not null default 0 check(thursday_minutes between 0 and 180),
 friday_minutes smallint not null default 0 check(friday_minutes between 0 and 180),
 saturday_minutes smallint not null default 0 check(saturday_minutes between 0 and 180),
 sunday_minutes smallint not null default 0 check(sunday_minutes between 0 and 180),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(end_date >= start_date)
);
create index if not exists school_study_schedule_learner_dates
 on public.school_learner_study_schedules(school_id,learner_user_id,start_date,end_date);

create table if not exists public.k53_study_sessions (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 schedule_id uuid not null references public.school_learner_study_schedules(id) on delete cascade,
 started_at timestamptz not null default now(),
 last_heartbeat_at timestamptz not null default now(),
 ended_at timestamptz,
 duration_seconds integer not null default 0 check(duration_seconds between 0 and 10800),
 session_status text not null default 'active' check(session_status in ('active','paused','ended','limit_reached'))
);
create index if not exists k53_study_sessions_school_learner_started
 on public.k53_study_sessions(school_id,learner_user_id,started_at desc);
create unique index if not exists k53_one_active_study_session_per_learner
 on public.k53_study_sessions(learner_user_id) where session_status='active';

alter table public.school_learner_study_schedules enable row level security;
alter table public.k53_study_sessions enable row level security;
grant select on public.school_learner_study_schedules,public.k53_study_sessions to authenticated;
grant insert,update,delete on public.school_learner_study_schedules to authenticated;
create policy study_schedule_school_manager_read on public.school_learner_study_schedules
 for select to authenticated using(private.can_manage_school(school_id) or private.is_platform_admin() or learner_user_id=auth.uid());
create policy study_schedule_manager_write on public.school_learner_study_schedules
 for all to authenticated using(private.can_manage_school(school_id) or private.is_platform_admin())
 with check(private.can_manage_school(school_id) or private.is_platform_admin());
create policy study_session_school_read on public.k53_study_sessions
 for select to authenticated using(private.can_manage_school(school_id) or private.has_school_role(school_id,array['instructor']) or private.is_platform_admin() or learner_user_id=auth.uid());
-- No direct client inserts/updates to authoritative study-time logs.
revoke insert,update,delete on public.k53_study_sessions from authenticated;

create or replace function public.k53_start_study_session(p_school_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_sched public.school_learner_study_schedules%rowtype;
 v_day date:=(now() at time zone 'Africa/Johannesburg')::date;
 v_dow integer:=extract(isodow from (now() at time zone 'Africa/Johannesburg'))::integer;
 v_allowed integer; v_used integer; v_session uuid;
begin
 if v_uid is null then raise exception 'Sign in required' using errcode='28000'; end if;
 if not exists(select 1 from public.school_memberships where school_id=p_school_id and user_id=v_uid and role='learner' and status='active')
 then raise exception 'Active learner membership required'; end if;
 select * into v_sched from public.school_learner_study_schedules
 where school_id=p_school_id and learner_user_id=v_uid and start_date<=v_day and end_date>=v_day
 order by created_at desc limit 1;
 if not found then raise exception 'No active study schedule for today'; end if;
 v_allowed:=case v_dow when 1 then v_sched.monday_minutes when 2 then v_sched.tuesday_minutes when 3 then v_sched.wednesday_minutes when 4 then v_sched.thursday_minutes when 5 then v_sched.friday_minutes when 6 then v_sched.saturday_minutes else v_sched.sunday_minutes end;
 if v_allowed<=0 then raise exception 'No study time allocated for today'; end if;
 select coalesce(sum(duration_seconds),0) into v_used from public.k53_study_sessions
 where school_id=p_school_id and learner_user_id=v_uid
 and (started_at at time zone 'Africa/Johannesburg')::date=v_day;
 if v_used>=v_allowed*60 then raise exception 'Your study allowance for today has been used'; end if;
 update public.k53_study_sessions set session_status='ended',ended_at=now()
 where learner_user_id=v_uid and session_status='active';
 insert into public.k53_study_sessions(school_id,learner_user_id,schedule_id,duration_seconds)
 values(p_school_id,v_uid,v_sched.id,0) returning id into v_session;
 return jsonb_build_object('session_id',v_session,'allowed_seconds',v_allowed*60,'used_seconds',v_used,'remaining_seconds',v_allowed*60-v_used);
end; $$;

create or replace function public.k53_heartbeat_study_session(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_s public.k53_study_sessions%rowtype; v_day date; v_allowed integer; v_used integer; v_elapsed integer;
begin
 select * into v_s from public.k53_study_sessions where id=p_session_id and learner_user_id=auth.uid() for update;
 if not found or v_s.session_status<>'active' then raise exception 'No active study session'; end if;
 v_day:=(now() at time zone 'Africa/Johannesburg')::date;
 if (v_s.started_at at time zone 'Africa/Johannesburg')::date<>v_day then
  update public.k53_study_sessions set session_status='ended',ended_at=now() where id=p_session_id;
  return jsonb_build_object('active',false,'remaining_seconds',0,'message','Study time resets at midnight South African time.');
 end if;
 select case extract(isodow from (now() at time zone 'Africa/Johannesburg'))::integer
  when 1 then monday_minutes when 2 then tuesday_minutes when 3 then wednesday_minutes when 4 then thursday_minutes when 5 then friday_minutes when 6 then saturday_minutes else sunday_minutes end
 into v_allowed from public.school_learner_study_schedules where id=v_s.schedule_id;
 v_elapsed:=greatest(0,least(60,extract(epoch from (now()-v_s.last_heartbeat_at))::integer));
 update public.k53_study_sessions set duration_seconds=least(10800,duration_seconds+v_elapsed),last_heartbeat_at=now()
 where id=p_session_id returning * into v_s;
 select coalesce(sum(duration_seconds),0) into v_used from public.k53_study_sessions
 where school_id=v_s.school_id and learner_user_id=v_s.learner_user_id
 and (started_at at time zone 'Africa/Johannesburg')::date=v_day;
 if v_used>=v_allowed*60 then
  update public.k53_study_sessions set session_status='limit_reached',ended_at=now() where id=p_session_id;
  return jsonb_build_object('active',false,'remaining_seconds',0,'message','Your study allowance for today has been used.');
 end if;
 return jsonb_build_object('active',true,'remaining_seconds',greatest(0,v_allowed*60-v_used),'used_seconds',v_used);
end; $$;

create or replace function public.k53_end_study_session(p_session_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_s public.k53_study_sessions%rowtype; v_elapsed integer;
begin
 select * into v_s from public.k53_study_sessions where id=p_session_id and learner_user_id=auth.uid() for update;
 if not found then return; end if;
 v_elapsed:=greatest(0,least(60,extract(epoch from (now()-v_s.last_heartbeat_at))::integer));
 update public.k53_study_sessions set duration_seconds=least(10800,duration_seconds+v_elapsed),last_heartbeat_at=now(),ended_at=now(),session_status='ended' where id=p_session_id and session_status='active';
end; $$;
revoke all on function public.k53_start_study_session(uuid),public.k53_heartbeat_study_session(uuid),public.k53_end_study_session(uuid) from public,anon;
grant execute on function public.k53_start_study_session(uuid),public.k53_heartbeat_study_session(uuid),public.k53_end_study_session(uuid) to authenticated;
commit;
