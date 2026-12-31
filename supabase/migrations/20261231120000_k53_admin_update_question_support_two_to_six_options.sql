-- Keep saved-question editing aligned with the 2–6 option authoring/import contract.
-- QA follow-up: the prior update RPC still required exactly four options.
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

 -- Remove options no longer present. Their private answer-key rows are removed
 -- by the FK cascade; remaining options are upserted without changing question identity.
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
  on conflict (question_id,option_id) do update
   set is_correct=excluded.is_correct;
  v_option_id:=null;
 end loop;
end;
$$;

revoke all on function public.k53_admin_update_question(uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.k53_admin_update_question(uuid,text,text,text,jsonb) to authenticated;

commit;
