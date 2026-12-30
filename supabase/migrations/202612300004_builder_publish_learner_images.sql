-- Bridge the simple Test Builder's saved questions into the learner-facing published assessment system.
-- Images are registered in question_media so LearnerPortal can sign and render them.
alter table public.k53_builder_tests add column if not exists learner_test_template_id uuid references public.test_templates(id) on delete set null;\n\ncreate or replace function public.k53_builder_publish_to_learners(p_test_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
 v_builder public.k53_builder_tests%rowtype;
 v_version uuid;
 v_category uuid;
 v_template uuid;
 v_question uuid;
 v_option_id uuid;
 v_count integer;
 v_correct integer;
 v_q record;
 v_o record;
 v_code text;
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 select * into v_builder from public.k53_builder_tests where id=p_test_id for update;
 if not found then raise exception 'Builder test not found'; end if;
 if v_builder.status<>'completed' then raise exception 'Mark the builder test complete before publishing it to learners'; end if;\n if v_builder.learner_test_template_id is not null then return v_builder.learner_test_template_id; end if;
 select count(*) into v_count from public.k53_builder_test_questions where test_id=p_test_id;
 if v_count<65 or v_count>70 then raise exception 'Learner publishing requires 65–70 questions. This test currently has %.',v_count; end if;
 if exists(
  select 1 from public.k53_builder_test_questions tq
  join public.k53_builder_questions q on q.id=tq.question_id
  where tq.test_id=p_test_id and (
   nullif(trim(q.prompt),'') is null
   or (select count(*) from public.k53_builder_question_options o where o.question_id=q.id) not between 2 and 6
   or (select count(*) from public.k53_builder_question_options o where o.question_id=q.id and o.is_correct)<>1
   or exists(select 1 from public.k53_builder_question_options o where o.question_id=q.id and nullif(trim(o.option_text),'') is null)
  )
 ) then raise exception 'Every question needs text, 2–6 complete options and exactly one correct answer'; end if;
 insert into public.content_categories(code,name,description,is_active)
 values('BUILDER-IMPORTED','Test Builder','Questions published from the simple Ekhaya Test Builder.',true)
 on conflict(code) do update set is_active=true
 returning id into v_category;
 insert into public.content_versions(version_code,title,status,notes,created_by)
 values('BUILDER-'||upper(replace(gen_random_uuid()::text,'-','')),'Builder: '||v_builder.title,'draft','Generated when publishing Test Builder questions to learner tests.',auth.uid())
 returning id into v_version;
 for v_q in
  select q.id,q.prompt,q.image_path,tq.display_order
  from public.k53_builder_test_questions tq
  join public.k53_builder_questions q on q.id=tq.question_id
  where tq.test_id=p_test_id order by tq.display_order
 loop
  v_code:='Q'||lpad(v_q.display_order::text,3,'0');
  insert into public.questions(content_version_id,category_id,question_code,prompt,status,created_by)
  values(v_version,v_category,v_code,v_q.prompt,'approved',auth.uid())
  returning id into v_question;
  for v_o in
   select option_key,option_text,is_correct,display_order
   from public.k53_builder_question_options where question_id=v_q.id order by display_order
  loop
   insert into public.question_options(question_id,option_key,option_text,display_order)
   values(v_question,v_o.option_key,v_o.option_text,v_o.display_order)
   returning id into v_option_id;
   insert into private.question_answer_keys(question_id,option_id,is_correct)
   values(v_question,v_option_id,v_o.is_correct);
  end loop;
  if v_q.image_path is not null then
   insert into public.question_media(question_id,storage_path,alt_text,media_type,display_order)
   values(v_question,v_q.image_path,'K53 question illustration','image',1);
  end if;
 end loop;
 update public.content_versions set status='published',published_at=now() where id=v_version;
 insert into public.test_templates(content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(v_version,v_category,'EB-'||upper(replace(gen_random_uuid()::text,'-','')),v_builder.title,'Published from Ekhaya Test Builder.',60,80,'published',auth.uid())
 returning id into v_template;
 insert into public.test_template_questions(test_template_id,question_id,display_order)
 select v_template,q.id,tq.display_order
 from public.k53_builder_test_questions tq
 join public.k53_builder_questions bq on bq.id=tq.question_id
 join public.questions q on q.content_version_id=v_version and q.question_code='Q'||lpad(tq.display_order::text,3,'0')
 where tq.test_id=p_test_id;
 return v_template;
end;
$$;
revoke all on function public.k53_builder_publish_to_learners(uuid) from public,anon;
grant execute on function public.k53_builder_publish_to_learners(uuid) to authenticated;
