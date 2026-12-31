-- School-controlled learner study-time enforcement (server-side).
-- Daily accounting uses Africa/Johannesburg local calendar; weekly window starts Monday.
begin;

create table if not exists public.school_study_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  enabled_from date,
  enabled_until date,
  daily_limit_minutes integer not null default 120 check (daily_limit_minutes between 1 and 180),
  weekly_limit_minutes integer not null default 480 check (weekly_limit_minutes between 1 and 480),
  allowed_start_time time,
  allowed_end_time time,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  check (enabled_until is null or enabled_from is null or enabled_until >= enabled_from),
  check ((allowed_start_time is null and allowed_end_time is null)
      or (allowed_start_time is not null and allowed_end_time is not null
          and allowed_start_time <> allowed_end_time))
);

alter table public.school_study_settings enable row level security;
drop policy if exists school_study_settings_manager_read on public.school_study_settings;
create policy school_study_settings_manager_read on public.school_study_settings
for select to authenticated using (private.can_manage_school(school_id) or private.has_school_role(school_id,array['instructor','learner']) or private.is_platform_admin());
drop policy if exists school_study_settings_manager_write on public.school_study_settings;
create policy school_study_settings_manager_write on public.school_study_settings
for all to authenticated using (private.can_manage_school(school_id) or private.is_platform_admin())
with check (private.can_manage_school(school_id) or private.is_platform_admin());
revoke insert,update,delete on public.school_study_settings from anon,authenticated;
grant select on public.school_study_settings to authenticated;

create or replace function public.k53_save_school_study_settings(
 p_school_id uuid,p_enabled_from date,p_enabled_until date,
 p_daily_limit_minutes integer,p_weekly_limit_minutes integer,
 p_allowed_start_time time,p_allowed_end_time time
) returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not private.can_manage_school(p_school_id) then raise exception 'Only school owners and administrators can set learner study limits' using errcode='42501'; end if;
 if p_daily_limit_minutes not between 1 and 180 then raise exception 'Daily limit must be between 1 and 180 minutes (3 hours maximum)'; end if;
 if p_weekly_limit_minutes not between 1 and 480 then raise exception 'Weekly limit must be between 1 and 480 minutes (8 hours maximum)'; end if;
 if p_enabled_until is not null and p_enabled_from is not null and p_enabled_until<p_enabled_from then raise exception 'End date cannot be before start date'; end if;
 if (p_allowed_start_time is null)<>(p_allowed_end_time is null) or p_allowed_start_time=p_allowed_end_time then raise exception 'Set a valid start and end time, or leave both empty for no daily time window'; end if;
 insert into public.school_study_settings(school_id,enabled_from,enabled_until,daily_limit_minutes,weekly_limit_minutes,allowed_start_time,allowed_end_time,updated_by,updated_at)
 values(p_school_id,p_enabled_from,p_enabled_until,p_daily_limit_minutes,p_weekly_limit_minutes,p_allowed_start_time,p_allowed_end_time,auth.uid(),now())
 on conflict(school_id) do update set enabled_from=excluded.enabled_from,enabled_until=excluded.enabled_until,daily_limit_minutes=excluded.daily_limit_minutes,weekly_limit_minutes=excluded.weekly_limit_minutes,allowed_start_time=excluded.allowed_start_time,allowed_end_time=excluded.allowed_end_time,updated_by=excluded.updated_by,updated_at=now();
 return jsonb_build_object('saved',true);
end; $$;
revoke all on function public.k53_save_school_study_settings(uuid,date,date,integer,integer,time,time) from public,anon;
grant execute on function public.k53_save_school_study_settings(uuid,date,date,integer,integer,time,time) to authenticated;

-- The RPC locks the learner membership row to serialize concurrent start requests.
-- Active assessment time counts from started_at to submit/expiry; sessions are bounded
-- by remaining daily and weekly allowance at start so a test cannot overrun a cap.
create or replace function public.k53_start_or_resume_school_test_session(p_school_id uuid,p_test_template_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_user_id uuid:=auth.uid(); v_existing uuid; v_session_id uuid;
 v_template public.test_templates%rowtype; v_settings public.school_study_settings%rowtype;
 v_local_now timestamp; v_local_today date; v_week_start date;
 v_used_today numeric; v_used_week numeric; v_remaining integer; v_allowed integer;
begin
 if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not exists(select 1 from public.schools s where s.id=p_school_id and s.status='active') then raise exception 'This driving school workspace is not active'; end if;
 perform 1 from public.school_memberships sm where sm.school_id=p_school_id and sm.user_id=v_user_id and sm.role='learner' and sm.status='active' for update;
 if not found then raise exception 'You do not have an active learner membership for this driving school'; end if;
 if not exists(select 1 from public.school_test_templates st where st.school_id=p_school_id and st.test_template_id=p_test_template_id) then raise exception 'This practice test is not assigned to your driving school'; end if;
 select * into v_template from public.test_templates where id=p_test_template_id and status='published';
 if not found then raise exception 'This practice test is not published'; end if;
 select * into v_settings from public.school_study_settings where school_id=p_school_id;
 if not found then
  v_settings.daily_limit_minutes:=120; v_settings.weekly_limit_minutes:=480;
  v_settings.enabled_from:=null; v_settings.enabled_until:=null;
  v_settings.allowed_start_time:=null; v_settings.allowed_end_time:=null;
 end if;
 v_local_now:=now() at time zone 'Africa/Johannesburg'; v_local_today:=v_local_now::date;
 v_week_start:=date_trunc('week',v_local_now)::date;
 if v_settings.enabled_from is not null and v_local_today<v_settings.enabled_from then raise exception 'Learner access has not opened yet'; end if;
 if v_settings.enabled_until is not null and v_local_today>v_settings.enabled_until then raise exception 'Learner access period has ended'; end if;
 if v_settings.allowed_start_time is not null and not (
   (v_settings.allowed_start_time<v_settings.allowed_end_time and v_local_now::time between v_settings.allowed_start_time and v_settings.allowed_end_time)
   or (v_settings.allowed_start_time>v_settings.allowed_end_time and (v_local_now::time>=v_settings.allowed_start_time or v_local_now::time<=v_settings.allowed_end_time))
 ) then raise exception 'This school allows study only during its configured daily time window'; end if;
 select coalesce(sum(greatest(0,least(180,extract(epoch from (coalesce(s.submitted_at,case when s.status='in_progress' then now() else s.expires_at end)-s.started_at))/60))),0)
 into v_used_today from public.test_sessions s
 where s.learner_user_id=v_user_id and s.school_id=p_school_id and s.started_at is not null
 and (s.started_at at time zone 'Africa/Johannesburg')::date=v_local_today
 and s.status in ('in_progress','submitted','expired');
 select coalesce(sum(greatest(0,least(480,extract(epoch from (coalesce(s.submitted_at,case when s.status='in_progress' then now() else s.expires_at end)-s.started_at))/60))),0)
 into v_used_week from public.test_sessions s
 where s.learner_user_id=v_user_id and s.school_id=p_school_id and s.started_at is not null
 and (s.started_at at time zone 'Africa/Johannesburg')::date>=v_week_start
 and s.status in ('in_progress','submitted','expired');
 v_remaining:=least(v_settings.daily_limit_minutes-ceil(v_used_today)::integer,v_settings.weekly_limit_minutes-ceil(v_used_week)::integer,
   floor(extract(epoch from ((v_local_today+1)::timestamp-v_local_now))/60)::integer);
 if v_remaining<=0 then raise exception 'Your school study-time allowance is used for today or this week'; end if;
 select id into v_existing from public.test_sessions where learner_user_id=v_user_id and school_id=p_school_id and status='in_progress' and expires_at>now() order by created_at desc limit 1 for update;
 if v_existing is not null then
  if exists(select 1 from public.test_sessions where id=v_existing and test_template_id=p_test_template_id) then return v_existing; end if;
  raise exception 'You already have an active test. Resume or submit it before starting another.';
 end if;
 v_allowed:=least(v_template.duration_minutes,v_remaining);
 v_session_id:=public.k53_start_test_session(p_test_template_id);
 update public.test_sessions set school_id=p_school_id,expires_at=least(expires_at,now()+make_interval(mins=>v_allowed))
 where id=v_session_id and learner_user_id=v_user_id;
 return v_session_id;
end; $$;
revoke all on function public.k53_start_or_resume_school_test_session(uuid,uuid) from public,anon;
grant execute on function public.k53_start_or_resume_school_test_session(uuid,uuid) to authenticated;

commit;
