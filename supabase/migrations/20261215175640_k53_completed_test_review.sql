begin;
create or replace function public.k53_get_test_review(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_user_id uuid:=auth.uid(); v_result jsonb;
begin
 if v_user_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not exists(select 1 from public.test_sessions s where s.id=p_session_id and s.learner_user_id=v_user_id and s.status='submitted') then
   raise exception 'Completed test review is unavailable';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'question_id',q.id,
   'prompt',q.prompt,
   'explanation',q.explanation,
   'selected_option',selected.option_text,
   'correct_option',correct.option_text,
   'is_correct',ta.is_correct
 ) order by q.question_code),'[]'::jsonb)
 into v_result
 from public.test_answers ta
 join public.questions q on q.id=ta.question_id
 join public.question_options selected on selected.id=ta.selected_option_id and selected.question_id=q.id
 left join lateral (
   select qo.option_text
   from private.question_answer_keys ak
   join public.question_options qo on qo.id=ak.option_id and qo.question_id=ak.question_id
   where ak.question_id=q.id and ak.is_correct=true
   limit 1
 ) correct on true
 where ta.session_id=p_session_id;
 return v_result;
end;
$$;
revoke all on function public.k53_get_test_review(uuid) from public,anon;
grant execute on function public.k53_get_test_review(uuid) to authenticated;
commit;