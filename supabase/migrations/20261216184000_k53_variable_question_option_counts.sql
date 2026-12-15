-- K53 multiple-choice questions may contain 2–6 options.
-- Keep option labels sequential (A..B through A..F) and require one private correct answer
-- before approval or publication. This supersedes earlier fixed-four-option gates.
begin;

create or replace function public.k53_admin_update_question(
 p_question_id uuid,
 p_question_code text,
 p_prompt text,
 p_explanation text,
 p_options jsonb
)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
 v_option jsonb;
 v_key text;
 v_text text;
 v_correct boolean;
 v_correct_count integer;
 v_option_count integer;
 v_option_keys text;
 v_option_id uuid;
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if nullif(trim(coalesce(p_question_code,'')),'') is null
   or nullif(trim(coalesce(p_prompt,'')),'') is null then
  raise exception 'Question code and prompt are required';
 end if;
 if p_options is null or jsonb_typeof(p_options)<>'array' then
  raise exception 'Answer options must be supplied as an array';
 end if;
 v_option_count:=jsonb_array_length(p_options);
 if v_option_count<2 or v_option_count>6 then
  raise exception 'A K53 question must have between 2 and 6 answer options';
 end if;
 select count(*) into v_correct_count
 from jsonb_array_elements(p_options) o
 where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct_count<>1 then
  raise exception 'Exactly one option must be marked as correct';
 end if;
 select string_agg(upper(trim(x.value->>'option_key')),',' order by x.ordinality)
 into v_option_keys
 from jsonb_array_elements(p_options) with ordinality as x(value,ordinality);
 if v_option_keys not in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F') then
  raise exception 'Option labels must be sequential from A and contain between 2 and 6 options';
 end if;
 if exists(select 1 from jsonb_array_elements(p_options) o where nullif(trim(o->>'option_text'),'') is null) then
  raise exception 'Option text cannot be empty';
 end if;

 update public.questions
 set question_code=trim(p_question_code),
     prompt=trim(p_prompt),
     explanation=nullif(trim(p_explanation),''),
     status='draft'
 where id=p_question_id and status in ('draft','review','rejected');
 if not found then raise exception 'Question not found or cannot be edited in its current state'; end if;

 -- Remove obsolete options first; private answer-key rows cascade with their option.
 delete from public.question_options qo
 where qo.question_id=p_question_id
   and not exists(
    select 1 from jsonb_array_elements(p_options) x
    where upper(trim(x->>'option_key'))=qo.option_key
   );

 for v_option in select value from jsonb_array_elements(p_options)
 loop
  v_key:=upper(trim(v_option->>'option_key'));
  v_text:=trim(v_option->>'option_text');
  v_correct:=lower(coalesce(v_option->>'is_correct','false'))='true';
  insert into public.question_options(question_id,option_key,option_text,display_order)
  values(p_question_id,v_key,v_text,ascii(v_key)-64)
  on conflict(question_id,option_key) do update
   set option_text=excluded.option_text,display_order=excluded.display_order
  returning id into v_option_id;
  insert into private.question_answer_keys(question_id,option_id,is_correct)
  values(p_question_id,v_option_id,v_correct)
  on conflict(question_id,option_id) do update
   set is_correct=excluded.is_correct;
  v_option_id:=null;
 end loop;
end;
$$;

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
 v_option_id uuid;
 v_option_count integer;
 v_option_keys text;
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if nullif(trim(coalesce(p_question_code,'')),'') is null
   or nullif(trim(coalesce(p_prompt,'')),'') is null then
  raise exception 'Question reference and prompt are required';
 end if;
 if p_options is null or jsonb_typeof(p_options)<>'array' then
  raise exception 'Answer options must be supplied as an array';
 end if;
 v_option_count:=jsonb_array_length(p_options);
 if v_option_count<2 or v_option_count>6 then
  raise exception 'A K53 question must have between 2 and 6 answer options';
 end if;
 select string_agg(upper(trim(x.value->>'option_key')),',' order by x.ordinality)
 into v_option_keys
 from jsonb_array_elements(p_options) with ordinality as x(value,ordinality);
 if v_option_keys not in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F') then
  raise exception 'Option labels must be sequential from A and contain between 2 and 6 options';
 end if;
 if exists(select 1 from jsonb_array_elements(p_options) o where nullif(trim(o->>'option_text'),'') is null) then
  raise exception 'Option text cannot be empty';
 end if;
 if p_correct_option_key is not null and upper(trim(p_correct_option_key)) not in ('A','B','C','D','E','F') then
  raise exception 'Correct answer must be A–F or null when not verified';
 end if;
 v_correct_key:=case when p_correct_option_key is null then null else upper(trim(p_correct_option_key)) end;
 if v_correct_key is not null and position(v_correct_key in v_option_keys)=0 then
  raise exception 'Correct answer must match one of the supplied options';
 end if;
 if not exists(select 1 from public.content_versions v where v.id=p_content_version_id and v.status in ('draft','review')) then
  raise exception 'Choose an editable draft or review content version';
 end if;
 if not exists(select 1 from public.content_categories c where c.id=p_category_id and c.is_active) then
  raise exception 'Choose an active content category';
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
  values(v_question_id,v_key,v_text,ascii(v_key)-64)
  returning id into v_option_id;
  if v_correct_key is not null then
   insert into private.question_answer_keys(question_id,option_id,is_correct)
   values(v_question_id,v_option_id,(v_key=v_correct_key));
  end if;
 end loop;
 return v_question_id;
end;
$$;

create or replace function public.k53_admin_publish_content_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path=''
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
 select count(*) into v_total from public.questions where content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then
  raise exception 'Every question in the version must be approved before publishing';
 end if;

 select count(*) into v_invalid
 from public.questions q
 where q.content_version_id=p_version_id
  and (
   (select count(*) from public.question_options o where o.question_id=q.id) not between 2 and 6
   or (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
      not in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
   or (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct=true)<>1
   or nullif(trim(q.prompt),'') is null
   or nullif(trim(q.question_code),'') is null
  );
 if v_invalid>0 then
  raise exception 'Publishing blocked: % question(s) have incomplete wording, 2–6 sequential options or exactly one answer key',v_invalid;
 end if;

 select count(*) into v_duplicate_codes
 from (select upper(trim(question_code)) from public.questions where content_version_id=p_version_id
  group by upper(trim(question_code)) having count(*)>1) duplicates;
 if v_duplicate_codes>0 then raise exception 'Publishing blocked: duplicate question references exist in this content version'; end if;

 if exists(
  select 1 from public.questions a join public.questions b
   on a.id<b.id
   and lower(regexp_replace(trim(a.prompt),'\\s+',' ','g'))=lower(regexp_replace(trim(b.prompt),'\\s+',' ','g'))
  where a.content_version_id=p_version_id and b.content_version_id=p_version_id
 ) then raise exception 'Publishing blocked: duplicate question wording exists in this content version'; end if;

 update public.content_versions set status='published',published_at=now()
 where id=p_version_id and status in ('draft','review');
 if not found then raise exception 'Content version not found or not publishable'; end if;
end;
$$;

create or replace function public.k53_admin_create_test_template(
 p_content_version_id uuid,
 p_category_id uuid,
 p_code text,
 p_title text,
 p_description text,
 p_duration_minutes integer,
 p_pass_mark_percent integer,
 p_question_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_template_id uuid; v_question_count integer;
begin
 if auth.uid() is null or not private.is_platform_admin() then raise exception 'Platform administrator access required' using errcode='42501'; end if;
 if nullif(trim(coalesce(p_code,'')),'') is null then raise exception 'Test code is required'; end if;
 if nullif(trim(coalesce(p_title,'')),'') is null then raise exception 'Test title is required'; end if;
 if p_duration_minutes is null or p_duration_minutes<1 or p_duration_minutes>240 then raise exception 'Duration must be between 1 and 240 minutes'; end if;
 if p_pass_mark_percent is null or p_pass_mark_percent<1 or p_pass_mark_percent>100 then raise exception 'Pass mark must be between 1 and 100'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<>70 then raise exception 'Every K53 practice test must contain exactly 70 questions'; end if;
 if cardinality(p_question_ids)<>(select count(distinct x) from unnest(p_question_ids) x) then raise exception 'Duplicate questions are not allowed'; end if;
 if not exists(select 1 from public.content_versions v where v.id=p_content_version_id and v.status in ('draft','review','published')) then raise exception 'Content version not found'; end if;
 if not exists(select 1 from public.content_categories c where c.id=p_category_id and c.is_active) then raise exception 'Active category not found'; end if;
 select count(*) into v_question_count
 from public.questions q
 where q.id=any(p_question_ids) and q.content_version_id=p_content_version_id
  and q.category_id=p_category_id and q.status='approved'
  and (select count(*) from public.question_options o where o.question_id=q.id) between 2 and 6
  and (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
      in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
  and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1
  and nullif(trim(q.prompt),'') is not null and nullif(trim(q.question_code),'') is not null;
 if v_question_count<>cardinality(p_question_ids) then
  raise exception 'Every selected question must be approved, complete, have 2–6 sequential options and one verified answer key, and belong to this version and category';
 end if;
 insert into public.test_templates(content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_content_version_id,p_category_id,trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid())
 returning id into v_template_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order)
 select v_template_id,x.question_id,x.ordinality::integer from unnest(p_question_ids) with ordinality as x(question_id,ordinality);
 return v_template_id;
end;
$$;

create or replace function public.k53_admin_publish_test_template(p_test_template_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare v_template public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.is_platform_admin() then raise exception 'Platform administrator access required' using errcode='42501'; end if;
 select * into v_template from public.test_templates where id=p_test_template_id for update;
 if not found then raise exception 'Test template not found'; end if;
 if v_template.status not in ('draft','review') then raise exception 'Test template is not in a publishable state'; end if;
 if nullif(trim(v_template.code),'') is null or nullif(trim(v_template.title),'') is null then raise exception 'Test code and title are required'; end if;
 if v_template.duration_minutes is null or v_template.duration_minutes<1 or v_template.duration_minutes>240 then raise exception 'Test duration is invalid'; end if;
 if v_template.pass_mark_percent is null or v_template.pass_mark_percent<1 or v_template.pass_mark_percent>100 then raise exception 'Test pass mark is invalid'; end if;
 if not exists(select 1 from public.content_versions v where v.id=v_template.content_version_id and v.status='published') then raise exception 'Publish the content version before publishing this test'; end if;
 select count(*) into v_total from public.test_template_questions tq where tq.test_template_id=p_test_template_id;
 select count(*) into v_valid
 from public.test_template_questions tq join public.questions q on q.id=tq.question_id
 where tq.test_template_id=p_test_template_id and q.status='approved'
  and q.content_version_id=v_template.content_version_id and q.category_id=v_template.category_id
  and nullif(trim(q.prompt),'') is not null and nullif(trim(q.question_code),'') is not null
  and (select count(*) from public.question_options o where o.question_id=q.id) between 2 and 6
  and (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
      in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
  and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1;
 if v_total<>70 then raise exception 'Publishing blocked: every K53 practice test must contain exactly 70 questions'; end if;
 if v_total<>v_valid then raise exception 'Publishing blocked: every test question must be approved, complete, have 2–6 sequential options and exactly one verified answer'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and status in ('draft','review');
 if not found then raise exception 'Test template is not in a publishable state'; end if;
end;
$$;

revoke all on function public.k53_admin_update_question(uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_admin_create_imported_question_draft(uuid,uuid,text,text,text,text,jsonb,text) from public,anon;
revoke all on function public.k53_admin_publish_content_version(uuid) from public,anon;
revoke all on function public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_admin_publish_test_template(uuid) from public,anon;

grant execute on function public.k53_admin_update_question(uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_admin_create_imported_question_draft(uuid,uuid,text,text,text,text,jsonb,text) to authenticated;
grant execute on function public.k53_admin_publish_content_version(uuid) to authenticated;
grant execute on function public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_admin_publish_test_template(uuid) to authenticated;

commit;
