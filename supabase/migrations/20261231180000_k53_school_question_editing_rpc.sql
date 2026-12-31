-- School-owned question editing. Any edit resets the question to draft so it
-- must be reviewed again before a content version can be published.
begin;

create or replace function public.k53_school_update_question(
 p_school_id uuid,
 p_question_id uuid,
 p_category_id uuid,
 p_question_code text,
 p_prompt text,
 p_options jsonb
) returns void
language plpgsql security definer set search_path=''
as $$
declare
 v_question public.questions%rowtype;
 v_option jsonb;
 v_key text;
 v_text text;
 v_correct_count integer;
 v_option_count integer;
 v_keys text;
 v_option_id uuid;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
  raise exception 'Active school manager access required' using errcode='42501';
 end if;
 select * into v_question from public.questions
 where id=p_question_id and school_id=p_school_id for update;
 if not found then raise exception 'Question not found in this school'; end if;
 if v_question.status not in ('draft','review','rejected') then
  raise exception 'Only draft, review or rejected school questions can be edited. Approved questions must be copied into a new draft.';
 end if;
 if not exists(select 1 from public.content_versions where id=v_question.content_version_id and school_id=p_school_id and status='draft') then
  raise exception 'Question content version must remain in this school and be a draft';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then
  raise exception 'Choose an active category';
 end if;
 if nullif(trim(coalesce(p_question_code,'')),'') is null or nullif(trim(coalesce(p_prompt,'')),'') is null then
  raise exception 'Question code and prompt are required';
 end if;
 if p_options is null or jsonb_typeof(p_options)<>'array' then raise exception 'Answer options must be supplied as an array'; end if;
 v_option_count:=jsonb_array_length(p_options);
 if v_option_count<2 or v_option_count>6 then raise exception 'A K53 question must have between 2 and 6 answer options'; end if;
 select count(*) into v_correct_count from jsonb_array_elements(p_options) o
 where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct_count<>1 then raise exception 'Exactly one option must be marked as correct'; end if;
 select string_agg(upper(trim(x.value->>'option_key')),',' order by x.ordinality)
 into v_keys from jsonb_array_elements(p_options) with ordinality as x(value,ordinality);
 if v_keys not in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F') then
  raise exception 'Option labels must be sequential from A and contain 2–6 options';
 end if;
 if exists(select 1 from jsonb_array_elements(p_options) o where nullif(trim(o->>'option_text'),'') is null) then
  raise exception 'Option text cannot be empty';
 end if;
 if exists(select 1 from public.questions q where q.school_id=p_school_id and q.content_version_id=v_question.content_version_id and q.question_code=trim(p_question_code) and q.id<>p_question_id) then
  raise exception 'This question code already exists in the selected school content version';
 end if;
 update public.questions set category_id=p_category_id,question_code=trim(p_question_code),prompt=trim(p_prompt),explanation=null,status='draft'
 where id=p_question_id and school_id=p_school_id;
 delete from public.question_options where question_id=p_question_id;
 for v_option in select value from jsonb_array_elements(p_options) loop
  v_key:=upper(trim(v_option->>'option_key')); v_text:=trim(v_option->>'option_text');
  insert into public.question_options(question_id,option_key,option_text,display_order)
  values(p_question_id,v_key,v_text,ascii(v_key)-64) returning id into v_option_id;
  insert into private.question_answer_keys(question_id,option_id,is_correct)
  values(p_question_id,v_option_id,lower(coalesce(v_option->>'is_correct','false'))='true');
 end loop;
end; $$;

revoke all on function public.k53_school_update_question(uuid,uuid,uuid,text,text,jsonb) from public,anon;
grant execute on function public.k53_school_update_question(uuid,uuid,uuid,text,text,jsonb) to authenticated;

commit;

create or replace function public.k53_school_get_question_for_edit(p_school_id uuid,p_question_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_q public.questions%rowtype; v_options jsonb;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_q from public.questions where id=p_question_id and school_id=p_school_id for update;
 if not found then raise exception 'Question not found in this school'; end if;
 if v_q.status not in ('draft','review','rejected') then raise exception 'Approved questions cannot be edited directly'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('option_key',qo.option_key,'option_text',qo.option_text,'is_correct',coalesce(k.is_correct,false)) order by qo.display_order),'[]'::jsonb)
 into v_options from public.question_options qo left join private.question_answer_keys k on k.question_id=qo.question_id and k.option_id=qo.id where qo.question_id=p_question_id;
 return jsonb_build_object('id',v_q.id,'category_id',v_q.category_id,'question_code',v_q.question_code,'prompt',v_q.prompt,'status',v_q.status,'options',v_options);
end; $$;
revoke all on function public.k53_school_get_question_for_edit(uuid,uuid) from public,anon;
grant execute on function public.k53_school_get_question_for_edit(uuid,uuid) to authenticated;
