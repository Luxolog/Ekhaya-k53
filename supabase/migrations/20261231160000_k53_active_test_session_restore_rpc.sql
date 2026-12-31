-- Restore an authenticated learner's active attempt without depending on
-- layered table SELECT policies to expose their own session row.
begin;

create or replace function public.k53_get_active_test_session()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.test_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode='28000';
  end if;
  if not private.k53_current_device_session_valid() then
    raise exception 'This device session is no longer authorized. Sign in again on this device.' using errcode='28000';
  end if;

  select s.* into v_session
  from public.test_sessions s
  where s.learner_user_id=v_user_id
    and s.status='in_progress'
    and s.expires_at>now()
  order by s.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id',v_session.id,
    'test_template_id',v_session.test_template_id,
    'expires_at',v_session.expires_at,
    'school_id',v_session.school_id,
    'status',v_session.status,
    'learner_user_id',v_session.learner_user_id,
    'created_at',v_session.created_at
  );
end;
$$;

revoke all on function public.k53_get_active_test_session() from public,anon;
grant execute on function public.k53_get_active_test_session() to authenticated;

commit;
