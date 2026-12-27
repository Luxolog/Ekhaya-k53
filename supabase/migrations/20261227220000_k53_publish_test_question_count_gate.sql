-- Enforce the production test question count at the database boundary.
-- Draft assembly remains flexible; publishing requires 65–70 questions.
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
 select * into v_template from public.test_templates where id=p_test_template_id;
 if not found then raise exception 'Test template not found'; end if;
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
   and (select count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1;
 if v_total<>v_valid then raise exception 'Every test question must be approved and have exactly one verified correct answer'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and status in ('draft','review');
 if not found then raise exception 'Test template is not in a publishable state'; end if;
end;
$$;
revoke all on function public.k53_admin_publish_test_template(uuid) from public,anon;
grant execute on function public.k53_admin_publish_test_template(uuid) to authenticated;
