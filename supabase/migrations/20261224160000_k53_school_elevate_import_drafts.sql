begin;

-- Secure school-owned imported question drafts. Unlike the manual authoring RPC,
-- this intentionally stores no answer key; a manager must independently verify it.
create or replace function public.k53_school_create_imported_question_draft(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_source_reference text,p_options jsonb
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Draft version does not belong to this school'; end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then
   raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or length(trim(p_question_code))>40
   or nullif(trim(p_prompt),'') is null or length(trim(p_prompt))>3000 then
   raise exception 'Question code and prompt are required and must be within limits'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then
   raise exception 'Provide 2 to 6 answer options'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x
   where x.k not in ('A','B','C','D','E','F') or x.n<>1) then
   raise exception 'Option labels must be unique A–F'; end if;
 if exists(select 1 from jsonb_array_elements(p_options) o where nullif(trim(o->>'option_text'),'') is null) then
   raise exception 'Option text is required'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,source_reference,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',nullif(trim(p_source_reference),''),auth.uid())
 returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   insert into public.question_options(question_id,option_key,option_text,display_order)
   values(v_id,v_key,v_text,ascii(v_key)-64);
 end loop;
 return v_id;
end; $$;
revoke all on function public.k53_school_create_imported_question_draft(uuid,uuid,uuid,text,text,text,text,jsonb) from public,anon;
grant execute on function public.k53_school_create_imported_question_draft(uuid,uuid,uuid,text,text,text,text,jsonb) to authenticated;

commit;
