begin;

-- Reapply the device-lease guard after later migrations replaced the exposed
-- start/submit RPC bodies. Keep the latest business logic behind guarded entrypoints.

alter function public.k53_start_test_session_unchecked(uuid)
  rename to k53_start_test_session_legacy_unchecked;
alter function public.k53_start_test_session(uuid)
  rename to k53_start_test_session_unchecked;

create or replace function public.k53_start_test_session(p_test_template_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
begin
  if not private.k53_current_device_session_valid() then
    raise exception 'This device session is no longer authorized. Sign in again on this device.' using errcode='28000';
  end if;
  return public.k53_start_test_session_unchecked(p_test_template_id);
end;
$$;

alter function public.k53_submit_test_unchecked(uuid,jsonb)
  rename to k53_submit_test_legacy_unchecked;
alter function public.k53_submit_test(uuid,jsonb)
  rename to k53_submit_test_unchecked;

create or replace function public.k53_submit_test(p_session_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
  if not private.k53_current_device_session_valid() then
    raise exception 'This device session is no longer authorized. Sign in again on this device.' using errcode='28000';
  end if;
  return public.k53_submit_test_unchecked(p_session_id,p_answers);
end;
$$;

revoke all on function public.k53_start_test_session_unchecked(uuid) from public,anon,authenticated;
revoke all on function public.k53_submit_test_unchecked(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.k53_start_test_session(uuid) from public,anon;
revoke all on function public.k53_submit_test(uuid,jsonb) from public,anon;
grant execute on function public.k53_start_test_session(uuid) to authenticated;
grant execute on function public.k53_submit_test(uuid,jsonb) to authenticated;

commit;
