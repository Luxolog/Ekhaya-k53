-- School-configured immediate answer feedback, with answer keys kept server-side.
begin;
create or replace function public.k53_get_immediate_answer_feedback(p_session_id uuid,p_question_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_session public.test_sessions%rowtype; v_draft public.test_session_answer_drafts%rowtype;
 v_mode text; v_correct_option text; v_selected_option text; v_is_correct boolean; v_explanation text;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_session from public.test_sessions where id=p_session_id and learner_user_id=auth.uid() for update;
 if not found or v_session.status<>'in_progress' or v_session.expires_at<=now() then raise exception 'Active learner test session required'; end if;
 select coalesce(s.branding->>'answer_feedback_mode','end') into v_mode from public.schools s where s.id=v_session.school_id;
 if coalesce(v_mode,'end')<>'immediate' then raise exception 'Immediate feedback is not enabled for this school'; end if;
 select * into v_draft from public.test_session_answer_drafts where session_id=p_session_id and question_id=p_question_id;
 if not found then raise exception 'Save an answer to this question before requesting feedback'; end if;
 if not exists(select 1 from public.test_template_questions tq join public.questions q on q.id=tq.question_id
   where tq.test_template_id=v_session.test_template_id and tq.question_id=p_question_id
   and q.status='approved' and q.content_version_id=v_session.content_version_id) then raise exception 'Question is not part of this test session'; end if;
 select qo.option_text into v_selected_option from public.question_options qo where qo.id=v_draft.selected_option_id and qo.question_id=p_question_id;
 select qo.option_text into v_correct_option from private.question_answer_keys ak
   join public.question_options qo on qo.id=ak.option_id and qo.question_id=ak.question_id
   where ak.question_id=p_question_id and ak.is_correct=true limit 1;
 select q.explanation into v_explanation from public.questions q where q.id=p_question_id;
 select exists(select 1 from private.question_answer_keys ak where ak.question_id=p_question_id and ak.option_id=v_draft.selected_option_id and ak.is_correct) into v_is_correct;
 if v_correct_option is null then raise exception 'Question answer key is not configured'; end if;
 return jsonb_build_object('is_correct',v_is_correct,'selected_option',v_selected_option,'correct_option',v_correct_option,'explanation',v_explanation);
end; $$;
revoke all on function public.k53_get_immediate_answer_feedback(uuid,uuid) from public,anon;
grant execute on function public.k53_get_immediate_answer_feedback(uuid,uuid) to authenticated;
commit;
