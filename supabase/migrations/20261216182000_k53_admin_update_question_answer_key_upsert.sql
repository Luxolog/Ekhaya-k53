-- Allow reviewers to add the first verified answer key when editing an imported draft.
-- Existing answer-key rows are updated; missing rows are inserted under the composite primary key.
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
 v_option_id uuid;
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if nullif(trim(coalesce(p_question_code,'')),'') is null or nullif(trim(coalesce(p_prompt,'')),'') is null then
  raise exception 'Question code and prompt are required';
 end if;
 if p_options is null or jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<>4 then
  raise exception 'Exactly four answer options are required';
 end if;
 select count(*) into v_correct_count
 from jsonb_array_elements(p_options) o
 where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct_count<>1 then
  raise exception 'Exactly one option must be marked as correct';
 end if;
 if exists (
  select 1 from (
   select upper(trim(o->>'option_key')) k,count(*) n
   from jsonb_array_elements(p_options) o group by 1
  ) x where x.k not in ('A','B','C','D') or x.n<>1
 ) then raise exception 'Option labels must be A, B, C and D exactly once'; end if;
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

 for v_option in select value from jsonb_array_elements(p_options)
 loop
  v_key:=upper(trim(v_option->>'option_key'));
  v_text:=trim(v_option->>'option_text');
  v_correct:=lower(coalesce(v_option->>'is_correct','false'))='true';
  update public.question_options
   set option_text=v_text
   where question_id=p_question_id and option_key=v_key
   returning id into v_option_id;
  if v_option_id is null then raise exception 'Existing option % is missing; use a new question instead',v_key; end if;
  insert into private.question_answer_keys(question_id,option_id,is_correct)
  values(p_question_id,v_option_id,v_correct)
  on conflict (question_id,option_id) do update
   set is_correct=excluded.is_correct;
  v_option_id:=null;
 end loop;
end;
$$;

revoke all on function public.k53_admin_update_question(uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.k53_admin_update_question(uuid,text,text,text,jsonb) to authenticated;

commit;
