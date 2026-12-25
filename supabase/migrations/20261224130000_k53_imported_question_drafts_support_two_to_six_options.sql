-- Align the document-import draft RPC with the existing authoring contract:
-- 2–6 authentic A–F options are accepted; no option text is fabricated.
begin;

create or replace function public.k53_admin_create_imported_question_draft(
 p_content_version_id uuid,
 p_category_id uuid,
 p_question_code text,
 p_prompt text,
 p_explanation text,
 p_source_reference text,
 p_options jsonb,
 p_correct_option_key text
)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
 v_question_id uuid;
 v_option jsonb;
 v_key text;
 v_text text;
 v_correct_key text;
 v_seen text[];
 v_count integer;
 v_expected text[];
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if nullif(trim(coalesce(p_question_code,'')),'') is null
   or nullif(trim(coalesce(p_prompt,'')),'') is null then
  raise exception 'Question reference and prompt are required';
 end if;
 if p_options is null or jsonb_typeof(p_options)<>'array' then
  raise exception 'Answer options must be a JSON array';
 end if;
 v_count:=jsonb_array_length(p_options);
 if v_count<2 or v_count>6 then
  raise exception 'Between two and six answer options are required';
 end if;
 if p_correct_option_key is not null and upper(trim(p_correct_option_key)) not in ('A','B','C','D','E','F') then
  raise exception 'Correct answer must match an option A–F or remain null until verified';
 end if;
 if not exists(select 1 from public.content_versions v where v.id=p_content_version_id and v.status in ('draft','review')) then
  raise exception 'Choose an editable draft or review content version';
 end if;
 if not exists(select 1 from public.content_categories c where c.id=p_category_id and c.is_active) then
  raise exception 'Choose an active content category';
 end if;
 v_expected:=array(select chr(64+n) from generate_series(1,v_count) n);
 for v_option in select value from jsonb_array_elements(p_options)
 loop
  v_key:=upper(trim(coalesce(v_option->>'option_key','')));
  v_text:=trim(coalesce(v_option->>'option_text',''));
  if v_key not in ('A','B','C','D','E','F') or v_key=any(coalesce(v_seen,array[]::text[])) then
   raise exception 'Options must contain consecutive A–F labels exactly once';
  end if;
  if v_text='' then raise exception 'Option text cannot be empty'; end if;
  v_seen:=array_append(coalesce(v_seen,array[]::text[]),v_key);
 end loop;
 if cardinality(v_seen)<>v_count or v_seen<>v_expected then
  raise exception 'Options must contain consecutive A–F labels exactly once';
 end if;
 v_correct_key:=case when p_correct_option_key is null then null else upper(trim(p_correct_option_key)) end;
 if v_correct_key is not null and not (v_correct_key=any(v_seen)) then
  raise exception 'Verified correct answer must match one of the supplied options';
 end if;

 insert into public.questions(content_version_id,category_id,question_code,prompt,explanation,source_reference,status,created_by)
 values(p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),
  nullif(trim(coalesce(p_explanation,'')),''),nullif(trim(coalesce(p_source_reference,'')),''),
  'draft',auth.uid())
 returning id into v_question_id;

 for v_option in select value from jsonb_array_elements(p_options)
 loop
  v_key:=upper(trim(v_option->>'option_key'));
  v_text:=trim(v_option->>'option_text');
  insert into public.question_options(question_id,option_key,option_text,display_order)
  values(v_question_id,v_key,v_text,ascii(v_key)-64);
  if v_correct_key is not null then
   insert into private.question_answer_keys(question_id,option_id,is_correct)
   select v_question_id,qo.id,(v_key=v_correct_key)
   from public.question_options qo
   where qo.question_id=v_question_id and qo.option_key=v_key;
  end if;
 end loop;
 return v_question_id;
end;
$$;

revoke all on function public.k53_admin_create_imported_question_draft(uuid,uuid,text,text,text,text,jsonb,text) from public,anon;
grant execute on function public.k53_admin_create_imported_question_draft(uuid,uuid,text,text,text,text,jsonb,text) to authenticated;

commit;
