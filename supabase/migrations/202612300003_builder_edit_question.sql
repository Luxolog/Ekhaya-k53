create or replace function public.k53_builder_update_question(p_question_id uuid,p_prompt text,p_options jsonb,p_image_path text default null) returns void
language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_correct int;
begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 if not exists(select 1 from public.k53_builder_questions where id=p_question_id) then raise exception 'Question not found'; end if;
 if length(trim(p_prompt))<1 then raise exception 'Question text is required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Add 2 to 6 answer options'; end if;
 if exists(select 1 from jsonb_array_elements(p_options) x where length(trim(x->>'option_text'))=0) then raise exception 'All answer options need text'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) x where coalesce((x->>'is_correct')::boolean,false);
 if v_correct<>1 then raise exception 'Select exactly one correct answer'; end if;
 update public.k53_builder_questions set prompt=trim(p_prompt),image_path=coalesce(p_image_path,image_path) where id=p_question_id;
 delete from public.k53_builder_question_options where question_id=p_question_id;
 insert into public.k53_builder_question_options(question_id,option_key,option_text,display_order,is_correct)
 select p_question_id,coalesce(x->>'option_key',''),trim(x->>'option_text'),ord,coalesce((x->>'is_correct')::boolean,false)
 from jsonb_array_elements(p_options) with ordinality as a(x,ord);
end $$;
grant execute on function public.k53_builder_update_question(uuid,text,jsonb,text) to authenticated;
