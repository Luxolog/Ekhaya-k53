begin;

-- Return possible exact duplicates to administrators only. Learners never receive this data.
create or replace function public.k53_admin_find_question_duplicates(
  p_prompt text,
  p_question_code text default null,
  p_exclude_question_id uuid default null
)
returns table (
  question_id uuid,
  question_code text,
  prompt text,
  status text,
  match_reason text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prompt text;
  v_code text;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  v_prompt := lower(regexp_replace(trim(coalesce(p_prompt,'')), '\s+', ' ', 'g'));
  v_code := upper(trim(coalesce(p_question_code,'')));
  if v_prompt = '' and v_code = '' then
    return;
  end if;
  return query
  select q.id, q.question_code, q.prompt, q.status,
    case
      when v_code <> '' and upper(trim(q.question_code)) = v_code then 'question reference'
      else 'exact question wording'
    end
  from public.questions q
  where (p_exclude_question_id is null or q.id <> p_exclude_question_id)
    and (
      (v_code <> '' and upper(trim(q.question_code)) = v_code)
      or (v_prompt <> '' and lower(regexp_replace(trim(q.prompt), '\s+', ' ', 'g')) = v_prompt)
    )
  order by q.created_at desc
  limit 25;
end;
$$;

revoke all on function public.k53_admin_find_question_duplicates(text,text,uuid) from public, anon;
grant execute on function public.k53_admin_find_question_duplicates(text,text,uuid) to authenticated;

-- Tighten release validation at the database boundary; UI checks are not trusted.
create or replace function public.k53_admin_publish_content_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_approved integer;
  v_invalid integer;
  v_duplicate_codes integer;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;

  select count(*) into v_total
  from public.questions where content_version_id=p_version_id;

  select count(*) into v_approved
  from public.questions where content_version_id=p_version_id and status='approved';

  if v_total=0 or v_total<>v_approved then
    raise exception 'Every question in the version must be approved before publishing';
  end if;

  select count(*) into v_invalid
  from public.questions q
  where q.content_version_id=p_version_id
    and (
      (select count(*) from public.question_options o where o.question_id=q.id) <> 4
      or (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct=true) <> 1
      or nullif(trim(q.prompt),'') is null
      or nullif(trim(q.question_code),'') is null
    );

  if v_invalid > 0 then
    raise exception 'Publishing blocked: % question(s) have incomplete wording, options or answer keys', v_invalid;
  end if;

  select count(*) into v_duplicate_codes
  from (
    select upper(trim(question_code))
    from public.questions
    where content_version_id=p_version_id
    group by upper(trim(question_code))
    having count(*) > 1
  ) duplicates;

  if v_duplicate_codes > 0 then
    raise exception 'Publishing blocked: duplicate question references exist in this content version';
  end if;

  if exists (
    select 1
    from public.questions a
    join public.questions b
      on a.id < b.id
     and lower(regexp_replace(trim(a.prompt), '\s+', ' ', 'g')) =
         lower(regexp_replace(trim(b.prompt), '\s+', ' ', 'g'))
    where a.content_version_id=p_version_id
      and b.content_version_id=p_version_id
  ) then
    raise exception 'Publishing blocked: duplicate question wording exists in this content version';
  end if;

  update public.content_versions
  set status='published', published_at=now()
  where id=p_version_id and status in ('draft','review');

  if not found then
    raise exception 'Content version not found or not publishable';
  end if;
end;
$$;

commit;
