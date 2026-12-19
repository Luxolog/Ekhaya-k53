-- K53 visual study materials: reusable central lessons plus optional school-owned lessons.
begin;

create table if not exists public.k53_learning_materials (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  category_id uuid references public.content_categories(id) on delete set null,
  title text not null check (length(trim(title)) between 3 and 180),
  slug text not null check (length(trim(slug)) between 2 and 180),
  summary text not null default '',
  lesson_body text not null default '',
  image_storage_path text,
  image_alt_text text,
  image_caption text,
  image_explanation text,
  learning_objectives text[] not null default '{}',
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (school_id, slug)
);

create index if not exists k53_learning_materials_publication_idx
  on public.k53_learning_materials(status, category_id, sort_order)
  where school_id is null;
create index if not exists k53_learning_materials_school_idx
  on public.k53_learning_materials(school_id, status, category_id, sort_order);

alter table public.k53_learning_materials enable row level security;

drop policy if exists k53_learning_materials_read on public.k53_learning_materials;
create policy k53_learning_materials_read on public.k53_learning_materials
for select to authenticated
using (
  private.is_platform_admin()
  or (school_id is null and status='published')
  or (school_id is not null and private.can_manage_school(school_id))
  or (
    school_id is not null and status='published'
    and exists (
      select 1 from public.school_memberships sm
      where sm.school_id=k53_learning_materials.school_id
        and sm.user_id=(select auth.uid()) and sm.status='active'
    )
  )
);

drop policy if exists k53_learning_materials_insert on public.k53_learning_materials;
create policy k53_learning_materials_insert on public.k53_learning_materials
for insert to authenticated
with check (
  created_by=(select auth.uid())
  and (
    (school_id is null and private.is_platform_admin())
    or (school_id is not null and private.can_manage_school(school_id))
  )
);

drop policy if exists k53_learning_materials_update on public.k53_learning_materials;
create policy k53_learning_materials_update on public.k53_learning_materials
for update to authenticated
using (
  (school_id is null and private.is_platform_admin())
  or (school_id is not null and private.can_manage_school(school_id))
)
with check (
  (school_id is null and private.is_platform_admin())
  or (school_id is not null and private.can_manage_school(school_id))
);

drop policy if exists k53_learning_materials_delete on public.k53_learning_materials;
create policy k53_learning_materials_delete on public.k53_learning_materials
for delete to authenticated
using (
  (school_id is null and private.is_platform_admin())
  or (school_id is not null and private.can_manage_school(school_id))
);

create or replace function public.k53_learning_materials_touch_updated_at()
returns trigger
language plpgsql
set search_path=''
as $$
begin
  new.updated_at=now();
  if new.status='published' and old.status is distinct from 'published' then
    new.published_at=now();
  end if;
  return new;
end;
$$;

drop trigger if exists k53_learning_materials_updated_at on public.k53_learning_materials;
create trigger k53_learning_materials_updated_at
before update on public.k53_learning_materials
for each row execute function public.k53_learning_materials_touch_updated_at();

commit;
