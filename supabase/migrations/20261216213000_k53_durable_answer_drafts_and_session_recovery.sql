-- M1: durable learner answer drafts and idempotent active-session recovery.
begin;

create table if not exists public.test_session_answer_drafts (
  session_id uuid not null references public.test_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_option_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (session_id, question_id),
  foreign key (question_id, selected_option_id)
    references public.question_options(question_id, id) on delete restrict
);

alter table public.test_session_answer_drafts enable row level security;
revoke all on public.test_session_answer_drafts from anon, authenticated;

create or replace function public.k53_save_test_answer_draft(
  p_session_id uuid,
  p_question_id uuid,
  p_option_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.test_sessions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='28000';
  end if;
  select * into v_session from public.test_sessions
  where id=p_session_id and learner_user_id=auth.uid()
  for update;
  if not found then raise exception 'Test session not found'; end if;
  if v_session.status <> 'in_progress' then raise exception 'Test session is not active'; end if;
  if v_session.expires_at <= now() then raise exception 'Test session has expired'; end if;
  if not exists (
    select 1 from public.test_template_questions tq
    join public.questions q on q.id=tq.question_id
    join public.question_options qo on qo.question_id=q.id
    where tq.test_template_id=v_session.test_template_id
      and q.id=p_question_id and qo.id=p_option_id
      and q.status='approved' and q.content_version_id=v_session.content_version_id
  ) then raise exception 'Selected answer does not belong to this test question'; end if;

  insert into public.test_session_answer_drafts(session_id,question_id,selected_option_id,updated_at)
  values(p_session_id,p_question_id,p_option_id,now())
  on conflict(session_id,question_id) do update
    set selected_option_id=excluded.selected_option_id, updated_at=excluded.updated_at;
end;
$$;

create or replace function public.k53_get_test_answer_drafts(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_session public.test_sessions%rowtype; v_answers jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_session from public.test_sessions
  where id=p_session_id and learner_user_id=auth.uid();
  if not found then raise exception 'Test session not found'; end if;
  if v_session.status <> 'in_progress' or v_session.expires_at <= now() then
    raise exception 'Test session is no longer active';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'question_id',d.question_id,'option_id',d.selected_option_id
  ) order by d.updated_at),'[]'::jsonb)
  into v_answers
  from public.test_session_answer_drafts d
  join public.test_template_questions tq
    on tq.test_template_id=v_session.test_template_id and tq.question_id=d.question_id
  where d.session_id=p_session_id;
  return v_answers;
end;
$$;

-- A learner may resume the same unexpired, unsubmitted personal attempt.
-- Locking the entitlement row serializes start requests for that learner.
create or replace function public.k53_start_or_resume_test_session(p_test_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_user_id uuid:=auth.uid(); v_existing uuid; v_entitlement public.learner_entitlements%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_entitlement from public.learner_entitlements
  where user_id=v_user_id for update;
  if not found then
    insert into public.learner_entitlements(user_id) values(v_user_id)
    on conflict(user_id) do nothing;
    select * into v_entitlement from public.learner_entitlements
    where user_id=v_user_id for update;
  end if;
  select id into v_existing from public.test_sessions
  where learner_user_id=v_user_id and test_template_id=p_test_template_id
    and school_id is null and status='in_progress' and expires_at>now()
  order by created_at desc limit 1 for update;
  if v_existing is not null then return v_existing; end if;
  return public.k53_start_test_session(p_test_template_id);
end;
$$;

create or replace function public.k53_start_or_resume_school_test_session(p_school_id uuid,p_test_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_user_id uuid:=auth.uid(); v_existing uuid; v_entitlement public.learner_entitlements%rowtype; v_session_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.schools s where s.id=p_school_id and s.status='active') then
    raise exception 'This driving school workspace is not active';
  end if;
  if not exists(select 1 from public.school_memberships sm where sm.school_id=p_school_id
    and sm.user_id=v_user_id and sm.role='learner' and sm.status='active') then
    raise exception 'You do not have an active learner membership for this driving school';
  end if;
  if not exists(select 1 from public.school_test_templates st where st.school_id=p_school_id
    and st.test_template_id=p_test_template_id) then
    raise exception 'This practice test is not assigned to your driving school';
  end if;
  select * into v_entitlement from public.learner_entitlements
  where user_id=v_user_id for update;
  if not found then
    insert into public.learner_entitlements(user_id) values(v_user_id)
    on conflict(user_id) do nothing;
    select * into v_entitlement from public.learner_entitlements where user_id=v_user_id for update;
  end if;
  select id into v_existing from public.test_sessions
  where learner_user_id=v_user_id and test_template_id=p_test_template_id
    and school_id=p_school_id and status='in_progress' and expires_at>now()
  order by created_at desc limit 1 for update;
  if v_existing is not null then return v_existing; end if;
  v_session_id:=public.k53_start_test_session(p_test_template_id);
  update public.test_sessions set school_id=p_school_id
  where id=v_session_id and learner_user_id=v_user_id;
  return v_session_id;
end;
$$;

revoke all on function public.k53_save_test_answer_draft(uuid,uuid,uuid) from public,anon;
revoke all on function public.k53_get_test_answer_drafts(uuid) from public,anon;
revoke all on function public.k53_start_or_resume_test_session(uuid) from public,anon;
revoke all on function public.k53_start_or_resume_school_test_session(uuid,uuid) from public,anon;
grant execute on function public.k53_save_test_answer_draft(uuid,uuid,uuid) to authenticated;
grant execute on function public.k53_get_test_answer_drafts(uuid) to authenticated;
grant execute on function public.k53_start_or_resume_test_session(uuid) to authenticated;
grant execute on function public.k53_start_or_resume_school_test_session(uuid,uuid) to authenticated;

commit;
