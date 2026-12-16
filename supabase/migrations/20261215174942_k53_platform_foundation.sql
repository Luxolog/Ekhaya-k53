-- Ekhaya K53 platform foundation
-- Central Ekhaya-owned content; independently controlled school tenants.
-- Supabase project: uokpkonbobxsmhfkdxug
-- Apply only to the dedicated Ekhaya K53 project.

begin;

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('platform_owner','content_admin','support_admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'pending' check (status in ('pending','active','suspended','closed')),
  owner_user_id uuid not null references auth.users(id),
  branding jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('school_owner','school_admin','instructor','learner')),
  status text not null default 'active' check (status in ('invited','active','suspended','removed')),
  created_at timestamptz not null default now(),
  unique (school_id, user_id)
);

create table if not exists public.content_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.content_versions (
  id uuid primary key default gen_random_uuid(),
  version_code text not null unique,
  title text not null,
  status text not null default 'draft' check (status in ('draft','review','published','archived')),
  notes text,
  created_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  content_version_id uuid not null references public.content_versions(id) on delete restrict,
  category_id uuid not null references public.content_categories(id) on delete restrict,
  question_code text not null,
  prompt text not null,
  explanation text,
  difficulty text not null default 'standard' check (difficulty in ('basic','standard','advanced')),
  question_type text not null default 'single_choice' check (question_type in ('single_choice')),
  status text not null default 'draft' check (status in ('draft','review','approved','rejected')),
  source_reference text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (content_version_id, question_code),
  unique (id, content_version_id)
);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_key text not null,
  option_text text not null,
  is_correct boolean not null default false,
  display_order integer not null,
  created_at timestamptz not null default now(),
  unique (question_id, option_key),
  unique (question_id, display_order),
  unique (question_id, id)
);

create table if not exists public.question_media (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  storage_path text not null unique,
  alt_text text,
  media_type text not null check (media_type in ('image','diagram','document')),
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.test_templates (
  id uuid primary key default gen_random_uuid(),
  content_version_id uuid not null references public.content_versions(id) on delete restrict,
  category_id uuid not null references public.content_categories(id) on delete restrict,
  code text not null unique,
  title text not null,
  description text,
  duration_minutes integer not null check (duration_minutes between 1 and 240),
  pass_mark_percent integer not null default 80 check (pass_mark_percent between 1 and 100),
  status text not null default 'draft' check (status in ('draft','review','published','archived')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.test_template_questions (
  test_template_id uuid not null references public.test_templates(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  display_order integer not null,
  primary key (test_template_id, question_id),
  unique (test_template_id, display_order)
);

create table if not exists public.learner_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_code text not null default 'free' check (plan_code in ('free','premium','premium_plus')),
  free_tests_granted integer not null default 3 check (free_tests_granted >= 0),
  free_tests_used integer not null default 0 check (free_tests_used >= 0),
  paid_tests_quota integer,
  paid_tests_used integer not null default 0 check (paid_tests_used >= 0),
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  entitlement_status text not null default 'active' check (entitlement_status in ('active','grace_period','on_hold','paused','expired','revoked')),
  updated_at timestamptz not null default now(),
  check (paid_tests_quota is null or paid_tests_quota >= 0),
  check (billing_period_end is null or billing_period_start is null or billing_period_end > billing_period_start)
);

create table if not exists public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  test_template_id uuid not null references public.test_templates(id) on delete restrict,
  content_version_id uuid not null references public.content_versions(id) on delete restrict,
  status text not null default 'issued' check (status in ('issued','in_progress','submitted','expired','voided')),
  started_at timestamptz,
  expires_at timestamptz not null,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.test_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.test_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_option_id uuid,
  is_correct boolean,
  answered_at timestamptz not null default now(),
  unique (session_id, question_id),
  foreign key (question_id, selected_option_id)
    references public.question_options(question_id, id) on delete restrict
);

create table if not exists public.test_submissions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.test_sessions(id) on delete restrict,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  total_questions integer not null check (total_questions > 0),
  correct_answers integer not null check (correct_answers between 0 and total_questions),
  score_percent numeric(5,2) not null check (score_percent between 0 and 100),
  passed boolean not null,
  completed_at timestamptz not null default now()
);

create table if not exists public.test_usage_events (
  id uuid primary key default gen_random_uuid(),
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null unique references public.test_sessions(id) on delete restrict,
  plan_code text not null check (plan_code in ('free','premium','premium_plus')),
  usage_period_start timestamptz,
  usage_period_end timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_school_memberships_user on public.school_memberships(user_id, status);
create index if not exists idx_questions_version_category on public.questions(content_version_id, category_id, status);
create index if not exists idx_test_sessions_learner_created on public.test_sessions(learner_user_id, created_at desc);
create index if not exists idx_test_sessions_school_created on public.test_sessions(school_id, created_at desc);
create index if not exists idx_test_submissions_learner_completed on public.test_submissions(learner_user_id, completed_at desc);
create index if not exists idx_test_usage_user_created on public.test_usage_events(learner_user_id, created_at desc);

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_user_roles r
    where r.user_id = (select auth.uid())
      and r.role in ('platform_owner','content_admin','support_admin')
  );
$$;

create or replace function private.has_school_role(p_school_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

create or replace function private.can_manage_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.schools s
    where s.id = p_school_id
      and s.owner_user_id = (select auth.uid())
  ) or private.has_school_role(p_school_id, array['school_owner','school_admin']);
$$;

revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.has_school_role(uuid,text[]) from public, anon;
revoke all on function private.can_manage_school(uuid) from public, anon;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.has_school_role(uuid,text[]) to authenticated;
grant execute on function private.can_manage_school(uuid) to authenticated;

create or replace function public.handle_new_k53_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name',''))
  on conflict (id) do nothing;

  insert into public.learner_entitlements (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_k53_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_k53 on auth.users;
create trigger on_auth_user_created_k53
after insert on auth.users
for each row execute function public.handle_new_k53_user();

create or replace function public.handle_new_k53_school()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.school_memberships (school_id, user_id, role, status)
  values (new.id, new.owner_user_id, 'school_owner', 'active')
  on conflict (school_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_k53_school() from public, anon, authenticated;

drop trigger if exists on_k53_school_created on public.schools;
create trigger on_k53_school_created
after insert on public.schools
for each row execute function public.handle_new_k53_school();

alter table public.profiles enable row level security;
alter table public.platform_user_roles enable row level security;
alter table public.schools enable row level security;
alter table public.school_memberships enable row level security;
alter table public.content_categories enable row level security;
alter table public.content_versions enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_media enable row level security;
alter table public.test_templates enable row level security;
alter table public.test_template_questions enable row level security;
alter table public.learner_entitlements enable row level security;
alter table public.test_sessions enable row level security;
alter table public.test_answers enable row level security;
alter table public.test_submissions enable row level security;
alter table public.test_usage_events enable row level security;
alter table public.platform_audit_events enable row level security;

create policy profiles_select_self_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or private.is_platform_admin()
  or exists (
    select 1 from public.school_memberships mine
    join public.school_memberships theirs on theirs.school_id = mine.school_id
    where mine.user_id = (select auth.uid()) and mine.status = 'active'
      and theirs.user_id = profiles.id and theirs.status = 'active'
      and mine.role in ('school_owner','school_admin','instructor')
  ));

create policy profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy platform_roles_select_self_or_admin on public.platform_user_roles
for select to authenticated
using (user_id = (select auth.uid()) or private.is_platform_admin());

create policy schools_select_member_or_admin on public.schools
for select to authenticated
using (owner_user_id = (select auth.uid())
  or private.has_school_role(id, array['school_owner','school_admin','instructor','learner'])
  or private.is_platform_admin());

create policy schools_insert_owner on public.schools
for insert to authenticated
with check (owner_user_id = (select auth.uid()) and status = 'pending');

create policy schools_update_manager on public.schools
for update to authenticated
using (private.can_manage_school(id) or private.is_platform_admin())
with check (private.can_manage_school(id) or private.is_platform_admin());

create policy school_memberships_select_school on public.school_memberships
for select to authenticated
using (user_id = (select auth.uid())
  or private.can_manage_school(school_id)
  or private.is_platform_admin()
  or private.has_school_role(school_id, array['instructor']));

create policy school_memberships_insert_manager on public.school_memberships
for insert to authenticated
with check (
  private.can_manage_school(school_id)
  and role in ('school_admin','instructor','learner')
  and status in ('invited','active')
);

create policy school_memberships_update_manager on public.school_memberships
for update to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin())
with check (private.can_manage_school(school_id) or private.is_platform_admin());

create policy content_categories_read_active on public.content_categories
for select to authenticated
using (is_active or private.is_platform_admin());

create policy content_categories_admin_manage on public.content_categories
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy content_versions_read_published_or_admin on public.content_versions
for select to authenticated
using (status = 'published' or private.is_platform_admin());

create policy content_versions_admin_manage on public.content_versions
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy questions_read_published_or_admin on public.questions
for select to authenticated
using (
  private.is_platform_admin()
  or (status = 'approved' and exists (
    select 1 from public.content_versions v
    where v.id = questions.content_version_id and v.status = 'published'
  ))
);

create policy questions_admin_manage on public.questions
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy question_options_read_published_or_admin on public.question_options
for select to authenticated
using (
  private.is_platform_admin()
  or exists (
    select 1 from public.questions q
    join public.content_versions v on v.id = q.content_version_id
    where q.id = question_options.question_id
      and q.status = 'approved' and v.status = 'published'
  )
);

create policy question_options_admin_manage on public.question_options
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy question_media_read_published_or_admin on public.question_media
for select to authenticated
using (
  private.is_platform_admin()
  or exists (
    select 1 from public.questions q
    join public.content_versions v on v.id = q.content_version_id
    where q.id = question_media.question_id
      and q.status = 'approved' and v.status = 'published'
  )
);

create policy question_media_admin_manage on public.question_media
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy test_templates_read_published_or_admin on public.test_templates
for select to authenticated
using (status = 'published' or private.is_platform_admin());

create policy test_templates_admin_manage on public.test_templates
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy test_template_questions_read_published_or_admin on public.test_template_questions
for select to authenticated
using (
  private.is_platform_admin()
  or exists (
    select 1 from public.test_templates t
    where t.id = test_template_questions.test_template_id and t.status = 'published'
  )
);

create policy test_template_questions_admin_manage on public.test_template_questions
for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy entitlements_select_self_or_admin on public.learner_entitlements
for select to authenticated
using (user_id = (select auth.uid()) or private.is_platform_admin());

create policy sessions_select_learner_school_or_admin on public.test_sessions
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or (school_id is not null and private.has_school_role(school_id, array['school_owner','school_admin','instructor']))
  or private.is_platform_admin()
);

create policy answers_select_learner_school_or_admin on public.test_answers
for select to authenticated
using (
  exists (
    select 1 from public.test_sessions s
    where s.id = test_answers.session_id
      and (s.learner_user_id = (select auth.uid())
        or (s.school_id is not null and private.has_school_role(s.school_id, array['school_owner','school_admin','instructor']))
        or private.is_platform_admin())
  )
);

create policy submissions_select_learner_school_or_admin on public.test_submissions
for select to authenticated
using (
  learner_user_id = (select auth.uid())
  or exists (
    select 1 from public.test_sessions s
    where s.id = test_submissions.session_id and s.school_id is not null
      and private.has_school_role(s.school_id, array['school_owner','school_admin','instructor'])
  )
  or private.is_platform_admin()
);

create policy usage_select_self_or_admin on public.test_usage_events
for select to authenticated
using (learner_user_id = (select auth.uid()) or private.is_platform_admin());

create policy audit_select_platform_admin on public.platform_audit_events
for select to authenticated
using (private.is_platform_admin());

-- No client-side writes to authoritative test accounting, entitlements, or audit tables.
revoke all on public.learner_entitlements, public.test_sessions, public.test_answers,
  public.test_submissions, public.test_usage_events, public.platform_audit_events
from anon, authenticated;
grant select on public.learner_entitlements, public.test_sessions, public.test_answers,
  public.test_submissions, public.test_usage_events to authenticated;
grant select on public.platform_audit_events to authenticated;

-- Content is authored and published only by Ekhaya platform administrators.
revoke insert, update, delete on public.platform_user_roles from anon, authenticated;
revoke insert, update, delete on public.content_versions, public.questions,
  public.question_options, public.question_media, public.test_templates,
  public.test_template_questions, public.content_categories
from anon, authenticated;

-- School owners manage school settings and membership; no school content authoring grants.
grant select, insert, update on public.schools to authenticated;
grant select, insert, update on public.school_memberships to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.platform_user_roles, public.content_categories,
  public.content_versions, public.questions, public.question_options,
  public.question_media, public.test_templates, public.test_template_questions
to authenticated;

-- Private content bucket; policies allow Ekhaya admins to upload and authenticated users
-- to read media only when it belongs to approved content in a published version.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('k53-content','k53-content',false,10485760,
  array['image/jpeg','image/png','image/webp','image/svg+xml','application/pdf'])
on conflict (id) do nothing;

create policy k53_content_read_published on storage.objects
for select to authenticated
using (
  bucket_id = 'k53-content'
  and (
    private.is_platform_admin()
    or exists (
      select 1 from public.question_media qm
      join public.questions q on q.id = qm.question_id
      join public.content_versions v on v.id = q.content_version_id
      where qm.storage_path = storage.objects.name
        and q.status = 'approved' and v.status = 'published'
    )
  )
);

create policy k53_content_admin_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'k53-content' and private.is_platform_admin());

create policy k53_content_admin_update on storage.objects
for update to authenticated
using (bucket_id = 'k53-content' and private.is_platform_admin())
with check (bucket_id = 'k53-content' and private.is_platform_admin());

create policy k53_content_admin_delete on storage.objects
for delete to authenticated
using (bucket_id = 'k53-content' and private.is_platform_admin());

commit;
