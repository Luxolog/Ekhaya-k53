-- Enforce the production test question count at the database boundary.
-- Preserve the complete validation contract from the 1–70 question builder,
-- while requiring 65–70 questions for publishable production test templates.
begin;

create or replace function public.k53_admin_publish_test_template(p_test_template_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare v_template public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.is_platform_admin() then
   raise exception 'Platform administrator access required' using errcode='42501';
 end if;

 select * into v_template from public.test_templates where id=p_test_template_id for update;
 if not found then raise exception 'Test template not found'; end if;
 if v_template.status not in ('draft','review') then raise exception 'Test template is not in a publishable state'; end if;
 if nullif(trim(v_template.code),'') is null or nullif(trim(v_template.title),'') is null then
   raise exception 'Test code and title are required';
 end if;
 if v_template.duration_minutes is null or v_template.duration_minutes<1 or v_template.duration_minutes>240 then
   raise exception 'Test duration is invalid';
 end if;
 if v_template.pass_mark_percent is null or v_template.pass_mark_percent<1 or v_template.pass_mark_percent>100 then
   raise exception 'Test pass mark is invalid';
 end if;
 if not exists(select 1 from public.content_versions v where v.id=v_template.content_version_id and v.status='published') then
   raise exception 'Publish the content version before publishing this test';
 end if;

 select count(*) into v_total from public.test_template_questions tq where tq.test_template_id=p_test_template_id;
 if v_total<65 or v_total>70 then
   raise exception 'Production tests must contain 65–70 questions; this test contains %',v_total;
 end if;

 select count(*) into v_valid
 from public.test_template_questions tq
 join public.questions q on q.id=tq.question_id
 where tq.test_template_id=p_test_template_id
   and q.status='approved'
   and q.content_version_id=v_template.content_version_id
   and q.category_id=v_template.category_id
   and nullif(trim(q.prompt),'') is not null
   and nullif(trim(q.question_code),'') is not null
   and (select count(*) from public.question_options o where o.question_id=q.id) between 2 and 6
   and (select string_agg(o.option_key,',' order by o.display_order) from public.question_options o where o.question_id=q.id)
       in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')
   and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1;

 if v_total<>v_valid then
   raise exception 'Publishing blocked: every test question must be approved, complete, have 2–6 sequential options and exactly one verified answer, and match the test version and category';
 end if;

 update public.test_templates set status='published' where id=p_test_template_id and status in ('draft','review');
 if not found then raise exception 'Test template is not in a publishable state'; end if;
end;
$$;

revoke all on function public.k53_admin_publish_test_template(uuid) from public,anon;
grant execute on function public.k53_admin_publish_test_template(uuid) to authenticated;

commit;
