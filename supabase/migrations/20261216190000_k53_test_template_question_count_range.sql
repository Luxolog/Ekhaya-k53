-- Allow K53 practice tests to contain any number of approved questions from 1 to 70.
-- Additive override preserving the existing template validations and 2–6 answer-option rules.
begin;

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
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'A K53 practice test must contain between 1 and 70 questions'; end if;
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
 if v_total<1 or v_total>70 then raise exception 'Publishing blocked: a K53 practice test must contain between 1 and 70 questions'; end if;
 if v_total<>v_valid then raise exception 'Publishing blocked: every test question must be approved, complete, have 2–6 sequential options and exactly one verified answer key'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and status in ('draft','review');
 if not found then raise exception 'Test template is not in a publishable state'; end if;
end;
$$;

revoke all on function public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_admin_publish_test_template(uuid) from public,anon;
grant execute on function public.k53_admin_create_test_template(uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_admin_publish_test_template(uuid) to authenticated;

commit;
