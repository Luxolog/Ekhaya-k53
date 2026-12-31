-- Harden school test authoring: reject duplicate question IDs and validate every
-- selected question against the same completeness rules used by central test publishing.
begin;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and notes='School-scoped practice content; school_id='||p_school_id::text) then
   raise exception 'Published school content version required';
 end if;
 if nullif(trim(coalesce(p_code,'')),'') is null or nullif(trim(coalesce(p_title,'')),'') is null then
   raise exception 'Test code and title are required';
 end if;
 if p_duration_minutes is null or p_duration_minutes not between 1 and 240
    or p_pass_mark_percent is null or p_pass_mark_percent not between 1 and 100 then
   raise exception 'Invalid duration or pass mark';
 end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then
   raise exception 'Select 1 to 70 questions';
 end if;
 if cardinality(p_question_ids)<>(select count(distinct x) from unnest(p_question_ids) x) then
   raise exception 'Duplicate questions are not allowed';
 end if;

 select count(*) into v_count
 from public.questions q
 where q.id=any(p_question_ids)
   and q.school_id=p_school_id
   and q.content_version_id=p_content_version_id
   and q.category_id=p_category_id
   and q.status='approved'
   and nullif(trim(q.prompt),'') is not null
   and (select count(*) from public.question_options o where o.question_id=q.id) between 2 and 6
   and (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
       in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
   and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;

 if v_count<>cardinality(p_question_ids) then
   raise exception 'Every selected question must be approved, school-owned, complete, have 2–6 sequential options and one verified answer key';
 end if;

 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid())
 returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order)
 select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft' for update;
 if not found then raise exception 'Draft test not found in this school'; end if;
 if nullif(trim(v_t.code),'') is null or nullif(trim(v_t.title),'') is null then raise exception 'Test code and title are required'; end if;
 if v_t.duration_minutes is null or v_t.duration_minutes not between 1 and 240
    or v_t.pass_mark_percent is null or v_t.pass_mark_percent not between 1 and 100 then
   raise exception 'Test duration or pass mark is invalid';
 end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and notes='School-scoped practice content; school_id='||p_school_id::text) then
   raise exception 'School content version must be published first';
 end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid
 from public.test_template_questions tq
 join public.questions q on q.id=tq.question_id
 where tq.test_template_id=p_test_template_id
   and q.school_id=p_school_id and q.status='approved'
   and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id
   and nullif(trim(q.prompt),'') is not null
   and (select count(*) from public.question_options o where o.question_id=q.id) between 2 and 6
   and (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
       in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
   and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total<1 or v_total>70 then raise exception 'Publishing blocked: select between 1 and 70 questions'; end if;
 if v_total<>(select count(distinct question_id) from public.test_template_questions where test_template_id=p_test_template_id) then
   raise exception 'Publishing blocked: duplicate questions are not allowed';
 end if;
 if v_total<>v_valid then
   raise exception 'Publishing blocked: every test question must be approved, complete, have 2–6 sequential options and exactly one verified answer key';
 end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test could not be published'; end if;
end; $$;

revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;

commit;
