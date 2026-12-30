-- Enforce one correct answer in the isolated simple K53 builder.
create or replace function public.k53_builder_add_question(p_test_id uuid,p_prompt text,p_options jsonb,p_image_path text default null) returns uuid
language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_q uuid; v_ord int; v_count int:=0; v_correct int:=0; item jsonb;
begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 if not exists(select 1 from public.k53_builder_tests where id=p_test_id and status='draft') then raise exception 'Choose an unfinished test'; end if;
 if length(trim(p_prompt))<1 then raise exception 'Question text is required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Add 2 to 6 answer options'; end if;
 if exists(select 1 from jsonb_array_elements(p_options) x where length(trim(x->>'option_text'))=0) then raise exception 'All answer options need text'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) x where coalesce((x->>'is_correct')::boolean,false);
 if v_correct<>1 then raise exception 'Select exactly one correct answer'; end if;
 insert into public.k53_builder_questions(prompt,image_path) values(trim(p_prompt),p_image_path) returning id into v_q;
 v_ord:=coalesce((select max(display_order)+1 from public.k53_builder_test_questions where test_id=p_test_id),1);
 for item in select value from jsonb_array_elements(p_options) loop
  insert into public.k53_builder_question_options(question_id,option_key,option_text,display_order,is_correct)
  values(v_q,coalesce(item->>'option_key',''),trim(item->>'option_text'),v_count+1,coalesce((item->>'is_correct')::boolean,false));
  v_count:=v_count+1;
 end loop;
 insert into public.k53_builder_test_questions(test_id,question_id,display_order) values(p_test_id,v_q,v_ord); return v_q;
end $$;
grant execute on function public.k53_builder_add_question(uuid,text,jsonb,text) to authenticated;
