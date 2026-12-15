begin;
create or replace function public.k53_admin_get_question_answer_key(p_question_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_key text;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  select qo.option_key into v_key
  from private.question_answer_keys ak
  join public.question_options qo on qo.id=ak.option_id and qo.question_id=ak.question_id
  where ak.question_id=p_question_id and ak.is_correct=true
  limit 1;
  if v_key is null then raise exception 'No verified correct answer exists for this question'; end if;
  return v_key;
end;
$$;
revoke all on function public.k53_admin_get_question_answer_key(uuid) from public,anon;
grant execute on function public.k53_admin_get_question_answer_key(uuid) to authenticated;
commit;