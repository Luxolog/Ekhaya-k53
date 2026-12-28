-- Allow independent test templates to be started and answered without a manual content version.
-- Legacy tests with content_version_id retain their version-bound validation.
begin;

create or replace function public.k53_start_test_session(p_test_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
 v_user_id uuid:=auth.uid();
 v_template public.test_templates%rowtype;
 v_entitlement public.learner_entitlements%rowtype;
 v_session_id uuid;
 v_linked integer;
 v_valid integer;
begin
 if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_template from public.test_templates
 where id=p_test_template_id and status='published';
 if not found then raise exception 'Test is unavailable'; end if;

 if v_template.content_version_id is not null then
   if not exists(select 1 from public.content_versions v where v.id=v_template.content_version_id and v.status='published') then
     raise exception 'Test content is not published';
   end if;
   if not exists(select 1 from public.test_template_questions tq join public.questions q on q.id=tq.question_id
     where tq.test_template_id=v_template.id and q.status='approved' and q.content_version_id=v_template.content_version_id) then
     raise exception 'Test does not contain approved questions';
   end if;
 else
   select count(*) into v_linked from public.test_template_questions tq where tq.test_template_id=v_template.id;
   select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id
     where tq.test_template_id=v_template.id and q.status='approved'
       and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1;
   if v_linked=0 or v_linked<>v_valid then raise exception 'Independent test has missing, unapproved, or unverified questions'; end if;
 end if;

 select * into v_entitlement from public.learner_entitlements where user_id=v_user_id for update;
 if not found then
   insert into public.learner_entitlements(user_id) values(v_user_id) returning * into v_entitlement;
 end if;
 if v_entitlement.plan_code='free' then
   if v_entitlement.free_tests_used>=v_entitlement.free_tests_granted then raise exception 'Free test allowance used. Choose a plan to continue.' using errcode='P0001'; end if;
 elsif v_entitlement.plan_code='premium' then
   if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null
     or v_entitlement.billing_period_end<=now() or v_entitlement.paid_tests_quota is null
     or v_entitlement.paid_tests_used>=v_entitlement.paid_tests_quota then
     raise exception 'No active Premium test allowance is available.' using errcode='P0001';
   end if;
 elsif v_entitlement.plan_code='premium_plus' then
   if v_entitlement.entitlement_status not in ('active','grace_period') or v_entitlement.billing_period_end is null
     or v_entitlement.billing_period_end<=now() then raise exception 'Premium Plus subscription is not active.' using errcode='P0001'; end if;
 else raise exception 'No valid test entitlement is available';
 end if;

 insert into public.test_sessions(learner_user_id,test_template_id,content_version_id,status,started_at,expires_at)
 values(v_user_id,v_template.id,v_template.content_version_id,'in_progress',now(),now()+make_interval(mins=>v_template.duration_minutes))
 returning id into v_session_id;
 return v_session_id;
end;
$$;

create or replace function public.k53_save_test_answer_draft(p_session_id uuid,p_question_id uuid,p_option_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_session public.test_sessions%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_session from public.test_sessions where id=p_session_id and learner_user_id=auth.uid() for update;
 if not found then raise exception 'Test session not found'; end if;
 if v_session.status<>'in_progress' then raise exception 'Test session is not active'; end if;
 if v_session.expires_at<=now() then raise exception 'Test session has expired'; end if;
 if not exists(select 1 from public.test_template_questions tq join public.questions q on q.id=tq.question_id
   join public.question_options qo on qo.question_id=q.id
   where tq.test_template_id=v_session.test_template_id and q.id=p_question_id and qo.id=p_option_id and q.status='approved'
   and (v_session.content_version_id is null or q.content_version_id=v_session.content_version_id)) then
   raise exception 'Selected answer does not belong to this test question';
 end if;
 insert into public.test_session_answer_drafts(session_id,question_id,selected_option_id,updated_at)
 values(p_session_id,p_question_id,p_option_id,now())
 on conflict(session_id,question_id) do update set selected_option_id=excluded.selected_option_id,updated_at=excluded.updated_at;
end;
$$;

revoke all on function public.k53_start_test_session(uuid) from public,anon;
revoke all on function public.k53_save_test_answer_draft(uuid,uuid,uuid) from public,anon;
grant execute on function public.k53_start_test_session(uuid) to authenticated;
grant execute on function public.k53_save_test_answer_draft(uuid,uuid,uuid) to authenticated;
commit;
