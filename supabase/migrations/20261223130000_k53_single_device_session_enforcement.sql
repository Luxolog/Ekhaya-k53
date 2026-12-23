begin;

-- One current browser/device lease per Supabase account. A fresh sign-in on a
-- second device rotates the lease and immediately makes the previous token stale.
create table if not exists private.k53_device_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device_token_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);
revoke all on private.k53_device_sessions from public, anon, authenticated;

create or replace function private.k53_current_device_session_valid()
returns boolean
language plpgsql stable security definer set search_path=''
as $$
declare
  v_token text;
  v_user uuid := auth.uid();
begin
  if v_user is null then return false; end if;
  begin
    v_token := (nullif(current_setting('request.headers', true), '')::jsonb
      ->> 'x-k53-device-session');
  exception when others then
    return false;
  end;
  if v_token is null or length(v_token) < 32 then return false; end if;
  return exists (
    select 1 from private.k53_device_sessions d
    where d.user_id=v_user
      and d.device_token_hash=md5(v_token)
      and d.expires_at > now()
  );
end;
$$;
revoke all on function private.k53_current_device_session_valid() from public,anon;
grant execute on function private.k53_current_device_session_valid() to authenticated;

create or replace function public.k53_register_device_session(p_device_token uuid)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_user uuid := auth.uid(); v_created timestamptz; v_replaced boolean := false;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_device_token is null then raise exception 'Device session token required'; end if;
  select created_at into v_created from private.k53_device_sessions
    where user_id=v_user and device_token_hash=md5(p_device_token::text) for update;
  if not found then v_replaced := exists(select 1 from private.k53_device_sessions where user_id=v_user);
    insert into private.k53_device_sessions(user_id,device_token_hash,created_at,last_seen_at,expires_at)
    values(v_user,md5(p_device_token::text),now(),now(),now()+interval '30 days')
    on conflict(user_id) do update set device_token_hash=excluded.device_token_hash,
      created_at=excluded.created_at,last_seen_at=excluded.last_seen_at,expires_at=excluded.expires_at;
  else
    update private.k53_device_sessions set last_seen_at=now(),expires_at=now()+interval '30 days'
      where user_id=v_user;
  end if;
  insert into public.platform_audit_events(actor_user_id,event_type,entity_type,entity_id,details)
    values(v_user,'k53_device_session_registered','user',v_user,
      jsonb_build_object('replaced_previous_device',v_replaced));
  return jsonb_build_object('registered',true,'replaced_previous_device',v_replaced);
end;
$$;
revoke all on function public.k53_register_device_session(uuid) from public,anon;
grant execute on function public.k53_register_device_session(uuid) to authenticated;

create or replace function public.k53_renew_device_session()
returns boolean language plpgsql security definer set search_path='' as $$
declare v_token text;
begin
  if auth.uid() is null then return false; end if;
  begin v_token := nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-k53-device-session';
  exception when others then return false; end;
  if v_token is null or length(v_token)<32 then return false; end if;
  update private.k53_device_sessions set last_seen_at=now(),expires_at=now()+interval '30 days'
    where user_id=auth.uid() and device_token_hash=md5(v_token) and expires_at>now();
  return found;
end; $$;
revoke all on function public.k53_renew_device_session() from public,anon;
grant execute on function public.k53_renew_device_session() to authenticated;

create or replace function public.k53_revoke_device_session()
returns void language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is null then return; end if;
  delete from private.k53_device_sessions where user_id=auth.uid();
end;
$$;
revoke all on function public.k53_revoke_device_session() from public,anon;
grant execute on function public.k53_revoke_device_session() to authenticated;

-- Require the current device lease on all authenticated learner/account data
-- access. Restrictive policies compose with existing tenant and role policies.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','schools','school_memberships','school_test_learner_assignments',
    'school_test_templates','school_instructor_learners','school_study_settings',
    'test_templates','test_template_questions','questions','question_options',
    'question_media','content_versions','content_categories',
    'learner_entitlements','test_sessions','test_answers','test_submissions',
    'test_usage_events','school_invitations','instructor_learner_assignments'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists k53_device_session_guard on public.%I',t);
      execute format('create policy k53_device_session_guard on public.%I as restrictive for all to authenticated using (private.k53_current_device_session_valid()) with check (private.k53_current_device_session_valid())',t);
    end if;
  end loop;
end $$;

commit;
