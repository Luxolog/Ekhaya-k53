-- Bounded admin Question Bank page RPC. Keep answer keys private while avoiding
-- repeated direct PostgREST reads through the complex question RLS policies.
create or replace function public.k53_admin_get_question_bank_page(
  p_offset integer default 0,
  p_page_size integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_limit integer := least(greatest(coalesce(p_page_size, 50), 1), 50);
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(page_row) order by page_row.created_at desc, page_row.id desc), '[]'::jsonb)
    into v_rows
  from (
    select
      q.id, q.question_code, q.prompt, q.status, q.category_id, q.content_version_id,
      q.explanation, q.created_at,
      jsonb_build_object('name', c.name) as content_categories,
      jsonb_build_object('title', v.title) as content_versions,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id, 'question_id', o.question_id, 'option_key', o.option_key,
          'option_text', o.option_text, 'display_order', o.display_order,
          'is_correct', coalesce(ak.is_correct, false)
        ) order by o.display_order)
        from public.question_options o
        left join private.question_answer_keys ak
          on ak.option_id = o.id and ak.question_id = o.question_id
        where o.question_id = q.id
      ), '[]'::jsonb) as question_options,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id, 'question_id', m.question_id, 'storage_path', m.storage_path,
          'alt_text', m.alt_text, 'caption', m.caption, 'media_type', m.media_type,
          'display_order', m.display_order
        ) order by m.display_order)
        from public.question_media m where m.question_id = q.id
      ), '[]'::jsonb) as question_media
    from public.questions q
    left join public.content_categories c on c.id = q.category_id
    left join public.content_versions v on v.id = q.content_version_id
    order by q.created_at desc, q.id desc
    offset v_offset limit v_limit
  ) page_row;

  return v_rows;
end;
$$;

revoke all on function public.k53_admin_get_question_bank_page(integer, integer) from public, anon;
grant execute on function public.k53_admin_get_question_bank_page(integer, integer) to authenticated;
