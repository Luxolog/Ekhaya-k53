create or replace function public.k53_admin_get_question_bank_status_summary(p_content_version_id uuid, p_category_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'total',count(*),
    'approved',count(*) filter(where q.status='approved'),
    'draft',count(*) filter(where q.status='draft'),
    'review',count(*) filter(where q.status='review'),
    'rejected',count(*) filter(where q.status='rejected'),
    'missing_answer_key',count(*) filter(where (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=0),
    'invalid_answer_key',count(*) filter(where (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)<>1),
    'invalid_option_count',count(*) filter(where (select count(*) from public.question_options o where o.question_id=q.id) not between 2 and 6)
  ) into v_result
  from public.questions q
  where q.content_version_id=p_content_version_id and q.category_id=p_category_id;
  return coalesce(v_result,'{}'::jsonb);
end;
$$;
revoke all on function public.k53_admin_get_question_bank_status_summary(uuid,uuid) from public, anon;
grant execute on function public.k53_admin_get_question_bank_status_summary(uuid,uuid) to authenticated;
