create or replace function public.k53_admin_get_test_builder_questions(p_content_version_id uuid, p_category_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;

  -- Bound the outer question set BEFORE aggregating. LIMIT on an aggregate query
  -- doesn't cap its input rows, so the previous version could return the entire bank.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'question_code',q.question_code,'prompt',q.prompt,'status',q.status,
    'content_version_id',q.content_version_id,'category_id',q.category_id,
    'options',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.id,'question_id',o.question_id,'option_key',o.option_key,
      'option_text',o.option_text,'display_order',o.display_order,'is_correct',coalesce(ak.is_correct,false)
    ) order by o.display_order) from public.question_options o left join private.question_answer_keys ak on ak.option_id=o.id and ak.question_id=o.question_id where o.question_id=q.id),'[]'::jsonb),
    'media',coalesce((select jsonb_agg(jsonb_build_object(
      'id',m.id,'question_id',m.question_id,'storage_path',m.storage_path,
      'alt_text',m.alt_text,'caption',m.caption,'media_type',m.media_type,'display_order',m.display_order
    ) order by m.display_order) from public.question_media m where m.question_id=q.id),'[]'::jsonb)
  ) order by q.question_code),'[]'::jsonb)
  into v_result
  from (
    select id,question_code,prompt,status,content_version_id,category_id
    from public.questions
    where content_version_id=p_content_version_id
      and category_id=p_category_id
      and status='approved'
    order by question_code
    limit 150
  ) q;
  return v_result;
end;
$$;

revoke all on function public.k53_admin_get_test_builder_questions(uuid,uuid) from public, anon;
grant execute on function public.k53_admin_get_test_builder_questions(uuid,uuid) to authenticated;
