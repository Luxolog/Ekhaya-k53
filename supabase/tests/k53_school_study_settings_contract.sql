-- School study-control RPC contract checks, disposable PostgreSQL only.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('15000000-0000-4000-8000-000000000001','study-owner@example.invalid',now(),'{}'::jsonb);
insert into public.schools(id,name,slug,status,owner_user_id,branding)
values ('75000000-0000-4000-8000-000000000001','Study Limit Contract School','study-limit-contract-school','active','15000000-0000-4000-8000-000000000001','{}'::jsonb);

select set_config('request.jwt.claim.sub','15000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.k53_save_school_study_settings(
 '75000000-0000-4000-8000-000000000001',current_date,current_date+30,120,480,'08:00','20:00'
);
reset role;
do $$
declare v public.school_study_settings%rowtype;
begin
 select * into v from public.school_study_settings where school_id='75000000-0000-4000-8000-000000000001';
 if not found or v.daily_limit_minutes<>120 or v.weekly_limit_minutes<>480
  or v.enabled_from<>current_date or v.enabled_until<>current_date+30
  or v.allowed_start_time<>time '08:00' or v.allowed_end_time<>time '20:00'
 then raise exception 'FAIL: school study controls did not persist exact configured values'; end if;
end $$;

set local role authenticated;
do $$
begin
 begin
  perform public.k53_save_school_study_settings('75000000-0000-4000-8000-000000000001',null,null,181,480,null,null);
  raise exception 'FAIL: daily allowance over hard 3-hour limit was accepted';
 exception when raise_exception then
  if sqlerrm like 'FAIL:%' then raise; end if;
 end;
 begin
  perform public.k53_save_school_study_settings('75000000-0000-4000-8000-000000000001',current_date+5,current_date,120,480,null,null);
  raise exception 'FAIL: reversed study access date range was accepted';
 exception when raise_exception then
  if sqlerrm like 'FAIL:%' then raise; end if;
 end;
end $$;
reset role;
rollback;
