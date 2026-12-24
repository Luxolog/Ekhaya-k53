-- Tenant-isolated school study manual.
begin;
create table if not exists public.school_study_manual(
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 180),
 body text not null check(length(trim(body)) between 1 and 50000),
 display_order integer not null default 0,
 is_published boolean not null default false,
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists idx_school_study_manual_school_publish_order on public.school_study_manual(school_id,is_published,display_order);
alter table public.school_study_manual enable row level security;
drop policy if exists school_study_manual_select on public.school_study_manual;
create policy school_study_manual_select on public.school_study_manual for select to authenticated using (private.can_manage_school(school_id) or (is_published and private.has_school_role(school_id,array['learner','instructor'])));
drop policy if exists school_study_manual_insert on public.school_study_manual;
create policy school_study_manual_insert on public.school_study_manual for insert to authenticated with check (private.can_manage_school(school_id) and created_by=auth.uid());
drop policy if exists school_study_manual_update on public.school_study_manual;
create policy school_study_manual_update on public.school_study_manual for update to authenticated using (private.can_manage_school(school_id)) with check (private.can_manage_school(school_id));
drop policy if exists school_study_manual_delete on public.school_study_manual;
create policy school_study_manual_delete on public.school_study_manual for delete to authenticated using (private.can_manage_school(school_id));
grant select,insert,update,delete on public.school_study_manual to authenticated;
commit;
