-- Isolated simple Test Builder + Question Bank. Legacy K53 content remains untouched.
create table if not exists public.k53_builder_tests (
 id uuid primary key default gen_random_uuid(), title text not null,
 status text not null default 'draft' check (status in ('draft','completed')),
 created_by uuid not null default auth.uid(), created_at timestamptz not null default now(), completed_at timestamptz
);
create table if not exists public.k53_builder_questions (
 id uuid primary key default gen_random_uuid(), prompt text not null, image_path text,
 created_by uuid not null default auth.uid(), created_at timestamptz not null default now()
);
create table if not exists public.k53_builder_question_options (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.k53_builder_questions(id) on delete cascade,
 option_key text not null, option_text text not null, display_order int not null, is_correct boolean not null default false
);
create table if not exists public.k53_builder_test_questions (
 test_id uuid not null references public.k53_builder_tests(id) on delete cascade,
 question_id uuid not null references public.k53_builder_questions(id) on delete restrict, display_order int not null,
 primary key(test_id,question_id)
);
alter table public.k53_builder_tests enable row level security;
alter table public.k53_builder_questions enable row level security;
alter table public.k53_builder_question_options enable row level security;
alter table public.k53_builder_test_questions enable row level security;
create or replace function public.k53_builder_admin_check() returns boolean
language sql stable security definer set search_path=public,private,pg_temp as $$ select private.is_platform_admin() $$;
create or replace function public.k53_builder_list() returns jsonb
language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 return jsonb_build_object(
 'tests',(select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]'::jsonb) from public.k53_builder_tests t),
 'questions',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'image_path',q.image_path,'created_at',q.created_at,'options',(select coalesce(jsonb_agg(to_jsonb(o) order by o.display_order),'[]'::jsonb) from public.k53_builder_question_options o where o.question_id=q.id),'tests',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'status',t.status)),'[]'::jsonb) from public.k53_builder_test_questions l join public.k53_builder_tests t on t.id=l.test_id where l.question_id=q.id))) order by q.created_at desc),'[]'::jsonb) from public.k53_builder_questions q));
end $$;
create or replace function public.k53_builder_create_test(p_title text) returns uuid
language plpgsql security definer set search_path=public,private,pg_temp as $$ declare v_id uuid; begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 if length(trim(p_title))<1 then raise exception 'Test name is required'; end if;
 insert into public.k53_builder_tests(title) values(trim(p_title)) returning id into v_id; return v_id;
end $$;
create or replace function public.k53_builder_add_question(p_test_id uuid,p_prompt text,p_options jsonb,p_image_path text default null) returns uuid
language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_q uuid; v_ord int; v_count int:=0; item jsonb;
begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 if not exists(select 1 from public.k53_builder_tests where id=p_test_id and status='draft') then raise exception 'Choose an unfinished test'; end if;
 if length(trim(p_prompt))<1 then raise exception 'Question text is required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Add 2 to 6 answer options'; end if;
 if exists(select 1 from jsonb_array_elements(p_options) x where length(trim(x->>'option_text'))=0) then raise exception 'All answer options need text'; end if;
 insert into public.k53_builder_questions(prompt,image_path) values(trim(p_prompt),p_image_path) returning id into v_q;
 v_ord:=coalesce((select max(display_order)+1 from public.k53_builder_test_questions where test_id=p_test_id),1);
 for item in select value from jsonb_array_elements(p_options) loop
  insert into public.k53_builder_question_options(question_id,option_key,option_text,display_order,is_correct)
  values(v_q,coalesce(item->>'option_key',''),trim(item->>'option_text'),v_count+1,coalesce((item->>'is_correct')::boolean,false));
  v_count:=v_count+1;
 end loop;
 insert into public.k53_builder_test_questions(test_id,question_id,display_order) values(p_test_id,v_q,v_ord); return v_q;
end $$;
create or replace function public.k53_builder_complete_test(p_test_id uuid) returns void
language plpgsql security definer set search_path=public,private,pg_temp as $$ begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 if not exists(select 1 from public.k53_builder_test_questions where test_id=p_test_id) then raise exception 'Add at least one question before completing'; end if;
 update public.k53_builder_tests set status='completed',completed_at=now() where id=p_test_id and status='draft';
 if not found then raise exception 'Test is not unfinished'; end if;
end $$;
create or replace function public.k53_builder_preview(p_test_id uuid) returns jsonb
language plpgsql security definer set search_path=public,private,pg_temp as $$ begin
 if not public.k53_builder_admin_check() then raise exception 'Platform administrator access required'; end if;
 return (select jsonb_build_object('test',to_jsonb(t),'questions',coalesce(jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'image_path',q.image_path,'options',(select coalesce(jsonb_agg(to_jsonb(o) order by o.display_order),'[]'::jsonb) from public.k53_builder_question_options o where o.question_id=q.id)) order by l.display_order),'[]'::jsonb)) from public.k53_builder_tests t left join public.k53_builder_test_questions l on l.test_id=t.id left join public.k53_builder_questions q on q.id=l.question_id where t.id=p_test_id group by t.id);
end $$;
grant execute on function public.k53_builder_list() to authenticated;
grant execute on function public.k53_builder_create_test(text) to authenticated;
grant execute on function public.k53_builder_add_question(uuid,text,jsonb,text) to authenticated;
grant execute on function public.k53_builder_complete_test(uuid) to authenticated;
grant execute on function public.k53_builder_preview(uuid) to authenticated;
