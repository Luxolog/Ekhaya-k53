-- Central study manual library with school-level assignment. Additive, review before applying.
begin;
create table if not exists public.study_manuals (
 id uuid primary key default gen_random_uuid(), code text not null unique, title text not null,
 description text, audience_codes text[] not null default array['1','2','3']::text[],
 source_reference text, rights_status text not null default 'original' check(rights_status in ('original','licensed','permission_pending','reference_only')),
 status text not null default 'draft' check(status in ('draft','review','published','archived')),
 version integer not null default 1 check(version>0), created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz,
 constraint study_manuals_publish_rights check(status <> 'published' or rights_status in ('original','licensed'))
);
create table if not exists public.study_manual_chapters (
 id uuid primary key default gen_random_uuid(), manual_id uuid not null references public.study_manuals(id) on delete cascade,
 chapter_code text not null, title text not null, summary text, body_markdown text not null default '', topic_code text,
 display_order integer not null default 0, status text not null default 'draft' check(status in ('draft','review','published','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(manual_id,chapter_code)
);
create table if not exists public.study_manual_assets (
 id uuid primary key default gen_random_uuid(), chapter_id uuid not null references public.study_manual_chapters(id) on delete cascade,
 asset_kind text not null check(asset_kind in ('image','diagram','video','document','external_link')),
 title text not null, storage_path text, external_url text, alt_text text, caption text, display_order integer not null default 0,
 source_reference text, rights_status text not null default 'original' check(rights_status in ('original','licensed','permission_pending','reference_only')),
 created_at timestamptz not null default now(),
 constraint study_asset_location check((storage_path is not null and external_url is null) or (storage_path is null and external_url is not null))
);
create table if not exists public.school_study_manual_assignments (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 manual_id uuid not null references public.study_manuals(id) on delete restrict, assigned_by uuid references auth.users(id) on delete set null,
 assigned_at timestamptz not null default now(), enabled boolean not null default true, unique(school_id,manual_id)
);
create table if not exists public.learner_study_progress (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 chapter_id uuid not null references public.study_manual_chapters(id) on delete cascade,
 status text not null default 'not_started' check(status in ('not_started','in_progress','completed')),
 last_position integer not null default 0 check(last_position>=0), completed_at timestamptz, updated_at timestamptz not null default now(),
 unique(school_id,learner_user_id,chapter_id)
);
create index if not exists study_manual_chapters_manual_order on public.study_manual_chapters(manual_id,status,display_order);
create index if not exists school_study_assignments_school_enabled on public.school_study_manual_assignments(school_id,enabled);
create index if not exists learner_study_progress_school_learner on public.learner_study_progress(school_id,learner_user_id,updated_at desc);
alter table public.study_manuals enable row level security;
alter table public.study_manual_chapters enable row level security;
alter table public.study_manual_assets enable row level security;
alter table public.school_study_manual_assignments enable row level security;
alter table public.learner_study_progress enable row level security;
drop policy if exists study_manuals_platform_admin_manage on public.study_manuals;
create policy study_manuals_platform_admin_manage on public.study_manuals for all to authenticated using(private.is_platform_admin()) with check(private.is_platform_admin());
drop policy if exists study_manuals_assigned_read on public.study_manuals;
create policy study_manuals_assigned_read on public.study_manuals for select to authenticated using(status='published' and rights_status in ('original','licensed') and exists(
 select 1 from public.school_study_manual_assignments a join public.schools sc on sc.id=a.school_id and sc.status='active'
 where a.manual_id=study_manuals.id and a.enabled and (private.can_manage_school(sc.id) or exists(
 select 1 from public.school_memberships sm where sm.school_id=sc.id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active'))));
drop policy if exists study_chapters_platform_admin_manage on public.study_manual_chapters;
create policy study_chapters_platform_admin_manage on public.study_manual_chapters for all to authenticated using(private.is_platform_admin()) with check(private.is_platform_admin());
drop policy if exists study_chapters_assigned_read on public.study_manual_chapters;
create policy study_chapters_assigned_read on public.study_manual_chapters for select to authenticated using(status='published' and exists(
 select 1 from public.study_manuals m join public.school_study_manual_assignments a on a.manual_id=m.id and a.enabled
 join public.schools s on s.id=a.school_id and s.status='active' where m.id=study_manual_chapters.manual_id and m.status='published' and m.rights_status in ('original','licensed')
 and (private.can_manage_school(s.id) or exists(select 1 from public.school_memberships sm where sm.school_id=s.id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active'))));
drop policy if exists study_assets_platform_admin_manage on public.study_manual_assets;
create policy study_assets_platform_admin_manage on public.study_manual_assets for all to authenticated using(private.is_platform_admin()) with check(private.is_platform_admin());
drop policy if exists study_assets_assigned_read on public.study_manual_assets;
create policy study_assets_assigned_read on public.study_manual_assets for select to authenticated using(exists(
 select 1 from public.study_manual_chapters c join public.study_manuals m on m.id=c.manual_id and m.status='published'
 join public.school_study_manual_assignments a on a.manual_id=m.id and a.enabled join public.schools s on s.id=a.school_id and s.status='active'
 where c.id=study_manual_assets.chapter_id and c.status='published' and m.rights_status in ('original','licensed') and study_manual_assets.rights_status in ('original','licensed') and (private.can_manage_school(s.id) or exists(
 select 1 from public.school_memberships sm where sm.school_id=s.id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active'))));
drop policy if exists school_study_assignments_manager_manage on public.school_study_manual_assignments;
create policy school_study_assignments_manager_manage on public.school_study_manual_assignments for all to authenticated using(private.can_manage_school(school_id)) with check(private.can_manage_school(school_id));
drop policy if exists school_study_assignments_assigned_read on public.school_study_manual_assignments;
create policy school_study_assignments_assigned_read on public.school_study_manual_assignments for select to authenticated using(private.can_manage_school(school_id) or exists(
 select 1 from public.school_memberships sm join public.schools s on s.id=sm.school_id and s.status='active'
 where sm.school_id=school_study_manual_assignments.school_id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active'));
drop policy if exists learner_study_progress_self_manage on public.learner_study_progress;
create policy learner_study_progress_self_manage on public.learner_study_progress for all to authenticated using(
 learner_user_id=(select auth.uid()) and exists(select 1 from public.school_memberships sm where sm.school_id=learner_study_progress.school_id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active')
 and exists(select 1 from public.school_study_manual_assignments a join public.study_manual_chapters c on c.manual_id=a.manual_id and c.status='published'
 join public.study_manuals m on m.id=a.manual_id and m.status='published' and m.rights_status in ('original','licensed') where a.school_id=learner_study_progress.school_id and a.enabled and c.id=learner_study_progress.chapter_id))
with check(learner_user_id=(select auth.uid()) and exists(select 1 from public.school_memberships sm where sm.school_id=learner_study_progress.school_id and sm.user_id=(select auth.uid()) and sm.role='learner' and sm.status='active')
 and exists(select 1 from public.school_study_manual_assignments a join public.study_manual_chapters c on c.manual_id=a.manual_id and c.status='published'
 join public.study_manuals m on m.id=a.manual_id and m.status='published' and m.rights_status in ('original','licensed') where a.school_id=learner_study_progress.school_id and a.enabled and c.id=learner_study_progress.chapter_id));
grant select on public.study_manuals,public.study_manual_chapters,public.study_manual_assets,public.school_study_manual_assignments to authenticated;
grant select,insert,update on public.learner_study_progress to authenticated;
commit;
