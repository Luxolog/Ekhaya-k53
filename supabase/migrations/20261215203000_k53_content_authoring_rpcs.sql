begin;
create or replace function public.k53_admin_create_question(
  p_content_version_id uuid,
  p_category_id uuid,
  p_question_code text,
  p_prompt text,
  p_explanation text,
  p_options jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question_id uuid;
  v_option jsonb;
  v_count integer;
  v_correct integer;
  v_key text;
  v_text text;
  v_correct_flag boolean;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  if jsonb_typeof(p_options)<>'array' then
    raise exception 'Options must be supplied as an array';
  end if;
  v_count:=jsonb_array_length(p_options);
  if v_count<2 or v_count>6 then
    raise exception 'A question must have between 2 and 6 options';
  end if;
  select count(*) into v_correct
  from jsonb_array_elements(p_options) o
  where lower(coalesce(o->>'is_correct','false'))='true';
  if v_correct<>1 then
    raise exception 'Exactly one option must be marked as correct';
  end if;
  if exists (
    select 1 from (
      select upper(trim(o->>'option_key')) as k, count(*) as n
      from jsonb_array_elements(p_options) o group by 1
    ) x where x.k is null or x.k='' or x.n>1
  ) then raise exception 'Option labels must be unique and non-empty'; end if;

  if not exists(select 1 from public.content_versions v where v.id=p_content_version_id and v.status in ('draft','review')) then
    raise exception 'Choose an editable draft or review content version';
  end if;
  if not exists(select 1 from public.content_categories c where c.id=p_category_id and c.is_active=true) then
    raise exception 'Choose an active content category';
  end if;

  insert into public.questions(
    content_version_id,category_id,question_code,prompt,explanation,status,created_by
  ) values(
    p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()
  ) returning id into v_question_id;

  for v_option in select value from jsonb_array_elements(p_options)
  loop
    v_key:=upper(trim(v_option->>'option_key'));
    v_text:=trim(v_option->>'option_text');
    v_correct_flag:=lower(coalesce(v_option->>'is_correct','false'))='true';
    if v_text is null or v_text='' then raise exception 'Option text cannot be empty'; end if;
    insert into public.question_options(question_id,option_key,option_text,display_order)
    values(v_question_id,v_key,v_text,ascii(v_key)-64);
    insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_question_id,qo.id,v_correct_flag
    from public.question_options qo
    where qo.question_id=v_question_id and qo.option_key=v_key;
  end loop;
  return v_question_id;
end;
$$;

create or replace function public.k53_admin_review_question(p_question_id uuid,p_approved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_key_count integer;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  select count(*) into v_key_count from private.question_answer_keys
  where question_id=p_question_id and is_correct=true;
  if p_approved and v_key_count<>1 then
    raise exception 'Question must have exactly one verified correct answer before approval';
  end if;
  update public.questions set status=case when p_approved then 'approved' else 'rejected' end
  where id=p_question_id and status in ('draft','review');
  if not found then raise exception 'Question not found or not in a reviewable state'; end if;
end;
$$;

create or replace function public.k53_admin_publish_content_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_total integer; v_approved integer;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  select count(*) into v_total from public.questions where content_version_id=p_version_id;
  select count(*) into v_approved from public.questions where content_version_id=p_version_id and status='approved';
  if v_total=0 or v_total<>v_approved then
    raise exception 'Every question in the version must be approved before publishing';
  end if;
  update public.content_versions set status='published',published_at=now()
  where id=p_version_id and status in ('draft','review');
  if not found then raise exception 'Content version not found or not publishable'; end if;
end;
$$;

revoke all on function public.k53_admin_create_question(uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_admin_review_question(uuid,boolean) from public,anon;
revoke all on function public.k53_admin_publish_content_version(uuid) from public,anon;
grant execute on function public.k53_admin_create_question(uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_admin_review_question(uuid,boolean) to authenticated;
grant execute on function public.k53_admin_publish_content_version(uuid) to authenticated;
commit;