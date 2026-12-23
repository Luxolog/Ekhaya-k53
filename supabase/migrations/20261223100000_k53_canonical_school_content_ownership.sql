-- Canonical school ownership for school-authored content versions.
-- Notes remain descriptive metadata; they are no longer an authorization boundary.
begin;

alter table public.content_versions
  add column if not exists school_id uuid references public.schools(id) on delete cascade;

do $backfill$
begin
  if exists (
    select 1 from public.content_versions
    where notes like 'School-scoped practice content; school_id=%'
      and notes !~ '^School-scoped practice content; school_id=[0-9a-fA-F-]{36}$'
  ) then
    raise exception 'Malformed school-content ownership marker found in content_versions.notes; reconcile manually before migration';
  end if;
  if exists (
    select 1 from public.content_versions v
    where v.notes ~ '^School-scoped practice content; school_id=[0-9a-fA-F-]{36}$'
      and not exists (
        select 1 from public.schools s
        where s.id=(substring(v.notes from 'school_id=([0-9a-fA-F-]{36})'))::uuid
      )
  ) then
    raise exception 'Orphaned school-content ownership marker found; reconcile manually before migration';
  end if;
end;
$backfill$;

-- A valid legacy marker and an already-populated canonical owner must agree.
-- Do not silently prefer either source if they conflict.
do $marker_consistency$
begin
 if exists (
   select 1 from public.content_versions v
   where v.notes ~ '^School-scoped practice content; school_id=[0-9a-fA-F-]{36}

drop policy if exists content_versions_read_published_or_admin on public.content_versions;
create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated using (
  private.is_platform_admin()
  or (status='published' and school_id is null)
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

drop policy if exists school_content_versions_lifecycle_assignment_guard on public.content_versions;
create policy school_content_versions_lifecycle_assignment_guard on public.content_versions
as restrictive for select to authenticated using (
  school_id is null
  or private.is_platform_admin()
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

-- Remove notes-derived shared/private classification from related tables too.
drop policy if exists questions_read_published_or_admin on public.questions;
create policy questions_read_published_or_admin on public.questions
for select to authenticated using (
 private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or (school_id is null and status='approved' and exists(select 1 from public.content_versions v
   where v.id=questions.content_version_id and v.status='published' and v.school_id is null))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists school_questions_lifecycle_assignment_guard on public.questions;
create policy school_questions_lifecycle_assignment_guard on public.questions
as restrictive for select to authenticated using (
 (school_id is null and exists(select 1 from public.content_versions v where v.id=questions.content_version_id and v.school_id is null))
 or private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists question_options_read_published_or_admin on public.question_options;
create policy question_options_read_published_or_admin on public.question_options
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists school_question_options_lifecycle_assignment_guard on public.question_options;
create policy school_question_options_lifecycle_assignment_guard on public.question_options
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists question_media_read_published_or_admin on public.question_media;
create policy question_media_read_published_or_admin on public.question_media
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

drop policy if exists school_question_media_lifecycle_assignment_guard on public.question_media;
create policy school_question_media_lifecycle_assignment_guard on public.question_media
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

-- Enforce the platform's fixed school team capacity during secure invitation acceptance.
-- Lock the school row so simultaneous acceptances cannot exceed role caps.
create or replace function public.k53_accept_school_invitation(
  p_token_hash text,p_user_id uuid,p_user_email text
) returns jsonb
language plpgsql security definer set search_path=public,private,auth
as $$
declare v_inv public.school_invitations%rowtype; v_school public.schools%rowtype;
 v_existing public.school_memberships%rowtype; v_email text; v_count integer;
begin
 if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
   or p_user_id is null or p_user_email is null then
  return jsonb_build_object('accepted',false,'status',400,'message','Invalid invitation details.');
 end if;
 select lower(email) into v_email from auth.users
 where id=p_user_id and email_confirmed_at is not null;
 if v_email is null or v_email<>lower(trim(p_user_email)) then
  return jsonb_build_object('accepted',false,'status',403,'message','Verify your email and sign in with the invited email address.');
 end if;
 select * into v_inv from public.school_invitations where token_hash=p_token_hash for update;
 if not found then return jsonb_build_object('accepted',false,'status',404,'message','Invitation not found or already used.'); end if;
 if lower(trim(v_inv.email))<>v_email then
  return jsonb_build_object('accepted',false,'status',403,'message','This invitation was sent to a different email address.');
 end if;
 if v_inv.status<>'pending' then return jsonb_build_object('accepted',false,'status',409,'message','This invitation is no longer active.'); end if;
 if v_inv.expires_at<=now() then
  update public.school_invitations set status='expired' where id=v_inv.id;
  return jsonb_build_object('accepted',false,'status',410,'message','This invitation has expired. Ask the school to send a new one.');
 end if;
 select * into v_school from public.schools where id=v_inv.school_id for update;
 if not found or v_school.status<>'active' then return jsonb_build_object('accepted',false,'status',409,'message','This school workspace is not currently accepting members.'); end if;
 select * into v_existing from public.school_memberships where school_id=v_inv.school_id and user_id=p_user_id for update;
 if found then return jsonb_build_object('accepted',false,'status',409,'message','An existing school membership needs administrator review before this invitation can be accepted.'); end if;
 if v_inv.role='instructor' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='instructor' and status in ('active','invited');
  if v_count>=2 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of two instructors.'); end if;
 elsif v_inv.role='school_admin' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='school_admin' and status in ('active','invited');
  if v_count>=1 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of one school administrator.'); end if;
 end if;
 insert into public.school_memberships(school_id,user_id,role,status) values(v_inv.school_id,p_user_id,v_inv.role,'active');
 update public.school_invitations set status='accepted',accepted_at=now() where id=v_inv.id;
 return jsonb_build_object('accepted',true,'school_id',v_inv.school_id,'role',v_inv.role);
end; $$;
revoke all on function public.k53_accept_school_invitation(text,uuid,text) from public,anon,authenticated;
grant execute on function public.k53_accept_school_invitation(text,uuid,text) to service_role;

-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;
-- School test-template reads must enforce current learner assignment and active school.
-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;

     and v.school_id is not null
     and v.school_id is distinct from
       (substring(v.notes from 'school_id=([0-9a-fA-F-]{36})'))::uuid
 ) then
   raise exception 'Legacy marker and canonical content-version school_id disagree; reconcile manually before migration';
 end if;
end;
$marker_consistency$;

update public.content_versions
set school_id=(substring(notes from 'school_id=([0-9a-fA-F-]{36})'))::uuid
where notes ~ '^School-scoped practice content; school_id=[0-9a-fA-F-]{36}

drop policy if exists content_versions_read_published_or_admin on public.content_versions;
create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated using (
  private.is_platform_admin()
  or (status='published' and school_id is null)
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

drop policy if exists school_content_versions_lifecycle_assignment_guard on public.content_versions;
create policy school_content_versions_lifecycle_assignment_guard on public.content_versions
as restrictive for select to authenticated using (
  school_id is null
  or private.is_platform_admin()
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

-- Remove notes-derived shared/private classification from related tables too.
drop policy if exists questions_read_published_or_admin on public.questions;
create policy questions_read_published_or_admin on public.questions
for select to authenticated using (
 private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or (school_id is null and status='approved' and exists(select 1 from public.content_versions v
   where v.id=questions.content_version_id and v.status='published' and v.school_id is null))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists school_questions_lifecycle_assignment_guard on public.questions;
create policy school_questions_lifecycle_assignment_guard on public.questions
as restrictive for select to authenticated using (
 (school_id is null and exists(select 1 from public.content_versions v where v.id=questions.content_version_id and v.school_id is null))
 or private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists question_options_read_published_or_admin on public.question_options;
create policy question_options_read_published_or_admin on public.question_options
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists school_question_options_lifecycle_assignment_guard on public.question_options;
create policy school_question_options_lifecycle_assignment_guard on public.question_options
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists question_media_read_published_or_admin on public.question_media;
create policy question_media_read_published_or_admin on public.question_media
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

drop policy if exists school_question_media_lifecycle_assignment_guard on public.question_media;
create policy school_question_media_lifecycle_assignment_guard on public.question_media
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

-- Enforce the platform's fixed school team capacity during secure invitation acceptance.
-- Lock the school row so simultaneous acceptances cannot exceed role caps.
create or replace function public.k53_accept_school_invitation(
  p_token_hash text,p_user_id uuid,p_user_email text
) returns jsonb
language plpgsql security definer set search_path=public,private,auth
as $$
declare v_inv public.school_invitations%rowtype; v_school public.schools%rowtype;
 v_existing public.school_memberships%rowtype; v_email text; v_count integer;
begin
 if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
   or p_user_id is null or p_user_email is null then
  return jsonb_build_object('accepted',false,'status',400,'message','Invalid invitation details.');
 end if;
 select lower(email) into v_email from auth.users
 where id=p_user_id and email_confirmed_at is not null;
 if v_email is null or v_email<>lower(trim(p_user_email)) then
  return jsonb_build_object('accepted',false,'status',403,'message','Verify your email and sign in with the invited email address.');
 end if;
 select * into v_inv from public.school_invitations where token_hash=p_token_hash for update;
 if not found then return jsonb_build_object('accepted',false,'status',404,'message','Invitation not found or already used.'); end if;
 if lower(trim(v_inv.email))<>v_email then
  return jsonb_build_object('accepted',false,'status',403,'message','This invitation was sent to a different email address.');
 end if;
 if v_inv.status<>'pending' then return jsonb_build_object('accepted',false,'status',409,'message','This invitation is no longer active.'); end if;
 if v_inv.expires_at<=now() then
  update public.school_invitations set status='expired' where id=v_inv.id;
  return jsonb_build_object('accepted',false,'status',410,'message','This invitation has expired. Ask the school to send a new one.');
 end if;
 select * into v_school from public.schools where id=v_inv.school_id for update;
 if not found or v_school.status<>'active' then return jsonb_build_object('accepted',false,'status',409,'message','This school workspace is not currently accepting members.'); end if;
 select * into v_existing from public.school_memberships where school_id=v_inv.school_id and user_id=p_user_id for update;
 if found then return jsonb_build_object('accepted',false,'status',409,'message','An existing school membership needs administrator review before this invitation can be accepted.'); end if;
 if v_inv.role='instructor' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='instructor' and status in ('active','invited');
  if v_count>=2 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of two instructors.'); end if;
 elsif v_inv.role='school_admin' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='school_admin' and status in ('active','invited');
  if v_count>=1 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of one school administrator.'); end if;
 end if;
 insert into public.school_memberships(school_id,user_id,role,status) values(v_inv.school_id,p_user_id,v_inv.role,'active');
 update public.school_invitations set status='accepted',accepted_at=now() where id=v_inv.id;
 return jsonb_build_object('accepted',true,'school_id',v_inv.school_id,'role',v_inv.role);
end; $$;
revoke all on function public.k53_accept_school_invitation(text,uuid,text) from public,anon,authenticated;
grant execute on function public.k53_accept_school_invitation(text,uuid,text) to service_role;

-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;
-- School test-template reads must enforce current learner assignment and active school.
-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;

  and school_id is null;

-- Canonical ownership must agree in both directions, including NULL labels.
do $consistency$
begin
 if exists(
   select 1 from public.questions q
   join public.content_versions v on v.id=q.content_version_id
   where q.school_id is distinct from v.school_id
 ) then
   raise exception 'Question/content-version school ownership mismatch (including missing owner); reconcile before migration';
 end if;

 if exists(
   select 1 from public.test_templates tt
   join public.content_versions v on v.id=tt.content_version_id
   where tt.school_id is distinct from v.school_id
 ) then
   raise exception 'Test-template/content-version school ownership mismatch; reconcile before migration';
 end if;

 if exists(
   select 1 from public.school_test_learner_assignments a
   join public.test_templates tt on tt.id=a.test_template_id
   where a.school_id is distinct from tt.school_id
 ) then
   raise exception 'Learner assignment/test-template school ownership mismatch; reconcile before migration';
 end if;

 if exists(
   select 1 from public.school_test_learner_assignments a
   where not exists(
     select 1 from public.school_memberships sm
     where sm.school_id=a.school_id and sm.user_id=a.learner_user_id
       and sm.role='learner'
   )
 ) then
   raise exception 'Learner assignment has no matching school learner membership; reconcile before migration';
 end if;
end;
$consistency$;

drop policy if exists content_versions_read_published_or_admin on public.content_versions;
create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated using (
  private.is_platform_admin()
  or (status='published' and school_id is null)
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

drop policy if exists school_content_versions_lifecycle_assignment_guard on public.content_versions;
create policy school_content_versions_lifecycle_assignment_guard on public.content_versions
as restrictive for select to authenticated using (
  school_id is null
  or private.is_platform_admin()
  or exists(select 1 from public.schools s where s.id=content_versions.school_id and private.can_manage_school(s.id))
  or exists(
    select 1 from public.school_test_learner_assignments a
    join public.test_templates tt on tt.id=a.test_template_id
    join public.schools s on s.id=a.school_id and s.status='active'
    join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
      and sm.role='learner' and sm.status='active'
    where a.learner_user_id=(select auth.uid())
      and a.school_id=content_versions.school_id
      and tt.content_version_id=content_versions.id and tt.status='published'
  )
);

-- Remove notes-derived shared/private classification from related tables too.
drop policy if exists questions_read_published_or_admin on public.questions;
create policy questions_read_published_or_admin on public.questions
for select to authenticated using (
 private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or (school_id is null and status='approved' and exists(select 1 from public.content_versions v
   where v.id=questions.content_version_id and v.status='published' and v.school_id is null))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists school_questions_lifecycle_assignment_guard on public.questions;
create policy school_questions_lifecycle_assignment_guard on public.questions
as restrictive for select to authenticated using (
 (school_id is null and exists(select 1 from public.content_versions v where v.id=questions.content_version_id and v.school_id is null))
 or private.is_platform_admin()
 or (school_id is not null and private.can_manage_school(school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=questions.id)
);

drop policy if exists question_options_read_published_or_admin on public.question_options;
create policy question_options_read_published_or_admin on public.question_options
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists school_question_options_lifecycle_assignment_guard on public.question_options;
create policy school_question_options_lifecycle_assignment_guard on public.question_options
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_options.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_options.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_options.question_id)
);

drop policy if exists question_media_read_published_or_admin on public.question_media;
create policy question_media_read_published_or_admin on public.question_media
for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.status='approved' and v.status='published' and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

drop policy if exists school_question_media_lifecycle_assignment_guard on public.question_media;
create policy school_question_media_lifecycle_assignment_guard on public.question_media
as restrictive for select to authenticated using (
 private.is_platform_admin()
 or exists(select 1 from public.questions q join public.content_versions v on v.id=q.content_version_id
   where q.id=question_media.question_id and q.school_id is null and v.school_id is null)
 or exists(select 1 from public.questions q where q.id=question_media.question_id and q.school_id is not null and private.can_manage_school(q.school_id))
 or exists(select 1 from public.school_test_learner_assignments a
   join public.test_template_questions tq on tq.test_template_id=a.test_template_id
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and tq.question_id=question_media.question_id)
);

-- Enforce the platform's fixed school team capacity during secure invitation acceptance.
-- Lock the school row so simultaneous acceptances cannot exceed role caps.
create or replace function public.k53_accept_school_invitation(
  p_token_hash text,p_user_id uuid,p_user_email text
) returns jsonb
language plpgsql security definer set search_path=public,private,auth
as $$
declare v_inv public.school_invitations%rowtype; v_school public.schools%rowtype;
 v_existing public.school_memberships%rowtype; v_email text; v_count integer;
begin
 if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
   or p_user_id is null or p_user_email is null then
  return jsonb_build_object('accepted',false,'status',400,'message','Invalid invitation details.');
 end if;
 select lower(email) into v_email from auth.users
 where id=p_user_id and email_confirmed_at is not null;
 if v_email is null or v_email<>lower(trim(p_user_email)) then
  return jsonb_build_object('accepted',false,'status',403,'message','Verify your email and sign in with the invited email address.');
 end if;
 select * into v_inv from public.school_invitations where token_hash=p_token_hash for update;
 if not found then return jsonb_build_object('accepted',false,'status',404,'message','Invitation not found or already used.'); end if;
 if lower(trim(v_inv.email))<>v_email then
  return jsonb_build_object('accepted',false,'status',403,'message','This invitation was sent to a different email address.');
 end if;
 if v_inv.status<>'pending' then return jsonb_build_object('accepted',false,'status',409,'message','This invitation is no longer active.'); end if;
 if v_inv.expires_at<=now() then
  update public.school_invitations set status='expired' where id=v_inv.id;
  return jsonb_build_object('accepted',false,'status',410,'message','This invitation has expired. Ask the school to send a new one.');
 end if;
 select * into v_school from public.schools where id=v_inv.school_id for update;
 if not found or v_school.status<>'active' then return jsonb_build_object('accepted',false,'status',409,'message','This school workspace is not currently accepting members.'); end if;
 select * into v_existing from public.school_memberships where school_id=v_inv.school_id and user_id=p_user_id for update;
 if found then return jsonb_build_object('accepted',false,'status',409,'message','An existing school membership needs administrator review before this invitation can be accepted.'); end if;
 if v_inv.role='instructor' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='instructor' and status in ('active','invited');
  if v_count>=2 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of two instructors.'); end if;
 elsif v_inv.role='school_admin' then
  select count(*) into v_count from public.school_memberships where school_id=v_inv.school_id and role='school_admin' and status in ('active','invited');
  if v_count>=1 then return jsonb_build_object('accepted',false,'status',409,'message','This school has reached its limit of one school administrator.'); end if;
 end if;
 insert into public.school_memberships(school_id,user_id,role,status) values(v_inv.school_id,p_user_id,v_inv.role,'active');
 update public.school_invitations set status='accepted',accepted_at=now() where id=v_inv.id;
 return jsonb_build_object('accepted',true,'school_id',v_inv.school_id,'role',v_inv.role);
end; $$;
revoke all on function public.k53_accept_school_invitation(text,uuid,text) from public,anon,authenticated;
grant execute on function public.k53_accept_school_invitation(text,uuid,text) to service_role;

-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;
-- School test-template reads must enforce current learner assignment and active school.
-- Restrictive RLS composes with older permissive policies using AND.
drop policy if exists school_template_lifecycle_assignment_guard on public.test_templates;
create policy school_template_lifecycle_assignment_guard on public.test_templates
as restrictive for select to authenticated using (
 school_id is null
 or private.is_platform_admin()
 or private.can_manage_school(school_id)
 or exists(select 1 from public.school_test_learner_assignments a
   join public.schools s on s.id=a.school_id and s.status='active'
   join public.school_memberships sm on sm.school_id=s.id and sm.user_id=a.learner_user_id
     and sm.role='learner' and sm.status='active'
   where a.learner_user_id=(select auth.uid()) and a.school_id=test_templates.school_id
     and a.test_template_id=test_templates.id)
);

-- Reassert school-authoring RPCs with canonical ownership checks.

-- Schools need a private draft version namespace; central published versions remain untouched.
create or replace function public.k53_school_create_content_version(
  p_school_id uuid, p_title text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then
   raise exception 'School must be active to author content';
 end if;
 if nullif(trim(p_title),'') is null then raise exception 'Version title is required'; end if;
 v_code := 'SCHOOL-'||replace(p_school_id::text,'-','')||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
 insert into public.content_versions(version_code,title,status,notes,school_id,created_by)
 values(v_code,trim(p_title),'draft','School-scoped practice content; school_id='||p_school_id::text,p_school_id,auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.k53_school_create_question(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,
 p_question_code text,p_prompt text,p_explanation text,p_options jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_opt jsonb; v_key text; v_text text; v_correct integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then
   raise exception 'Active school manager access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.schools where id=p_school_id and status='active') then raise exception 'School is not active'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='draft' and school_id=p_school_id) then
   raise exception 'Version does not belong to this school or is not editable';
 end if;
 if not exists(select 1 from public.content_categories where id=p_category_id and is_active) then raise exception 'Choose an active category'; end if;
 if nullif(trim(p_question_code),'') is null or nullif(trim(p_prompt),'') is null then raise exception 'Question code and prompt are required'; end if;
 if jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<2 or jsonb_array_length(p_options)>6 then raise exception 'Provide 2 to 6 answer options'; end if;
 select count(*) into v_correct from jsonb_array_elements(p_options) o where lower(coalesce(o->>'is_correct','false'))='true';
 if v_correct<>1 then raise exception 'Mark exactly one correct answer'; end if;
 if exists(select 1 from (select upper(trim(o->>'option_key')) k,count(*) n from jsonb_array_elements(p_options) o group by 1) x where x.k not in ('A','B','C','D','E','F') or x.n<>1) then raise exception 'Option labels must be unique A–F'; end if;
 insert into public.questions(school_id,content_version_id,category_id,question_code,prompt,explanation,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,trim(p_question_code),trim(p_prompt),nullif(trim(p_explanation),''),'draft',auth.uid()) returning id into v_id;
 for v_opt in select value from jsonb_array_elements(p_options) loop
   v_key:=upper(trim(v_opt->>'option_key')); v_text:=trim(v_opt->>'option_text');
   if nullif(v_text,'') is null then raise exception 'Option text is required'; end if;
   insert into public.question_options(question_id,option_key,option_text,display_order) values(v_id,v_key,v_text,ascii(v_key)-64);
   insert into private.question_answer_keys(question_id,option_id,is_correct)
    select v_id,id,lower(coalesce(v_opt->>'is_correct','false'))='true' from public.question_options where question_id=v_id and option_key=v_key;
 end loop;
 return v_id;
end; $$;

create or replace function public.k53_school_review_question(p_school_id uuid,p_question_id uuid,p_approved boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.questions where id=p_question_id and school_id=p_school_id and status in ('draft','review')) then raise exception 'Question not found in this school or not reviewable'; end if;
 if p_approved and (select count(*) from private.question_answer_keys where question_id=p_question_id and is_correct)<>1 then raise exception 'Exactly one correct answer is required'; end if;
 update public.questions set status=case when p_approved then 'approved' else 'rejected' end where id=p_question_id and school_id=p_school_id and status in ('draft','review');
end; $$;

create or replace function public.k53_school_publish_version(p_school_id uuid,p_version_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_total integer; v_approved integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_version_id and status in ('draft','review') and school_id=p_school_id) then raise exception 'Version does not belong to this school'; end if;
 select count(*) into v_total from public.questions where school_id=p_school_id and content_version_id=p_version_id;
 select count(*) into v_approved from public.questions where school_id=p_school_id and content_version_id=p_version_id and status='approved';
 if v_total=0 or v_total<>v_approved then raise exception 'Approve every question before publishing'; end if;
 update public.content_versions set status='published',published_at=now() where id=p_version_id;
end; $$;

create or replace function public.k53_school_create_test_template(
 p_school_id uuid,p_content_version_id uuid,p_category_id uuid,p_code text,p_title text,p_description text,
 p_duration_minutes integer,p_pass_mark_percent integer,p_question_ids uuid[]
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_count integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 if not exists(select 1 from public.content_versions where id=p_content_version_id and status='published' and school_id=p_school_id) then raise exception 'Published school content version required'; end if;
 if p_duration_minutes not between 1 and 240 or p_pass_mark_percent not between 1 and 100 then raise exception 'Invalid duration or pass mark'; end if;
 if p_question_ids is null or cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70 then raise exception 'Select 1 to 70 questions'; end if;
 select count(*) into v_count from public.questions q where q.id=any(p_question_ids) and q.school_id=p_school_id and q.content_version_id=p_content_version_id and q.category_id=p_category_id and q.status='approved' and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_count<>cardinality(p_question_ids) then raise exception 'Selected questions must be approved, school-owned and have verified answer keys'; end if;
 insert into public.test_templates(school_id,content_version_id,category_id,code,title,description,duration_minutes,pass_mark_percent,status,created_by)
 values(p_school_id,p_content_version_id,p_category_id,'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code),trim(p_title),nullif(trim(p_description),''),p_duration_minutes,p_pass_mark_percent,'draft',auth.uid()) returning id into v_id;
 insert into public.test_template_questions(test_template_id,question_id,display_order) select v_id,x.id,x.ordinality::integer from unnest(p_question_ids) with ordinality x(id,ordinality);
 return v_id;
end; $$;

create or replace function public.k53_school_publish_test(p_school_id uuid,p_test_template_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_t public.test_templates%rowtype; v_total integer; v_valid integer;
begin
 if auth.uid() is null or not private.can_manage_school(p_school_id) then raise exception 'Active school manager access required' using errcode='42501'; end if;
 select * into v_t from public.test_templates where id=p_test_template_id and school_id=p_school_id and status='draft';
 if not found then raise exception 'Draft test not found in this school'; end if;
 if not exists(select 1 from public.content_versions where id=v_t.content_version_id and status='published' and school_id=p_school_id) then raise exception 'School content version must be published first'; end if;
 select count(*) into v_total from public.test_template_questions where test_template_id=p_test_template_id;
 select count(*) into v_valid from public.test_template_questions tq join public.questions q on q.id=tq.question_id where tq.test_template_id=p_test_template_id and q.school_id=p_school_id and q.status='approved' and q.content_version_id=v_t.content_version_id and q.category_id=v_t.category_id and (select count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct)=1;
 if v_total=0 or v_total<>v_valid then raise exception 'All test questions must be approved and belong to this school'; end if;
 update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id;
end; $$;

revoke all on function public.k53_school_create_content_version(uuid,text) from public,anon;
revoke all on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) from public,anon;
revoke all on function public.k53_school_review_question(uuid,uuid,boolean) from public,anon;
revoke all on function public.k53_school_publish_version(uuid,uuid) from public,anon;
revoke all on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) from public,anon;
revoke all on function public.k53_school_publish_test(uuid,uuid) from public,anon;
grant execute on function public.k53_school_create_content_version(uuid,text) to authenticated;
grant execute on function public.k53_school_create_question(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;
grant execute on function public.k53_school_review_question(uuid,uuid,boolean) to authenticated;
grant execute on function public.k53_school_publish_version(uuid,uuid) to authenticated;
grant execute on function public.k53_school_create_test_template(uuid,uuid,uuid,text,text,text,integer,integer,uuid[]) to authenticated;
grant execute on function public.k53_school_publish_test(uuid,uuid) to authenticated;


-- Ensure learner sessions inherit tenant ownership from the selected published test,
-- rather than trusting a client-supplied school_id.
create or replace function private.k53_set_session_school_from_template()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_school_id uuid;
begin
 select school_id into v_school_id from public.test_templates where id=new.test_template_id and status='published';
 if not found then raise exception 'Published test template not found'; end if;
 new.school_id:=v_school_id;
 return new;
end; $$;
drop trigger if exists k53_session_school_from_template on public.test_sessions;
create trigger k53_session_school_from_template
before insert on public.test_sessions
for each row execute function private.k53_set_session_school_from_template();

commit;
