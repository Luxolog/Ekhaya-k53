-- Ekhaya K53 central visual study materials and managed image storage.
begin;

create table if not exists public.k53_learning_materials (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  category_id uuid references public.content_categories(id) on delete set null,
  category text not null default 'Road signs',
  title text not null check (length(trim(title)) between 3 and 180),
  slug text not null check (length(trim(slug)) between 2 and 180),
  summary text not null default '',
  lesson_body text not null default '',
  image_storage_path text,
  image_alt_text text,
  image_caption text,
  image_explanation text,
  image_fit text not null default 'contain' check (image_fit in ('contain','cover','none')),
  image_position text not null default '50% 50%',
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
  on public.k53_learning_materials(status, category, sort_order)
  where school_id is null;

alter table public.k53_learning_materials enable row level security;

drop policy if exists k53_learning_materials_read on public.k53_learning_materials;
create policy k53_learning_materials_read on public.k53_learning_materials
for select to authenticated
using (
  private.is_platform_admin()
  or (school_id is null and status='published')
);

drop policy if exists k53_learning_materials_insert on public.k53_learning_materials;
create policy k53_learning_materials_insert on public.k53_learning_materials
for insert to authenticated
with check (school_id is null and created_by=(select auth.uid()) and private.is_platform_admin());

drop policy if exists k53_learning_materials_update on public.k53_learning_materials;
create policy k53_learning_materials_update on public.k53_learning_materials
for update to authenticated
using (school_id is null and private.is_platform_admin())
with check (school_id is null and private.is_platform_admin());

drop policy if exists k53_learning_materials_delete on public.k53_learning_materials;
create policy k53_learning_materials_delete on public.k53_learning_materials
for delete to authenticated
using (school_id is null and private.is_platform_admin());

create or replace function public.k53_learning_materials_touch_updated_at()
returns trigger language plpgsql set search_path=''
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

-- Private bucket: lessons are served with short-lived signed URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('k53-learning-materials','k53-learning-materials',false,8388608,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists k53_learning_media_admin_read on storage.objects;
create policy k53_learning_media_admin_read on storage.objects
for select to authenticated using (
  bucket_id='k53-learning-materials'
  and (
    private.is_platform_admin()
    or exists (
      select 1 from public.k53_learning_materials lesson
      where lesson.school_id is null
        and lesson.status='published'
        and lesson.image_storage_path=storage.objects.name
    )
  )
);

drop policy if exists k53_learning_media_admin_insert on storage.objects;
create policy k53_learning_media_admin_insert on storage.objects
for insert to authenticated with check (bucket_id='k53-learning-materials' and private.is_platform_admin());

drop policy if exists k53_learning_media_admin_update on storage.objects;
create policy k53_learning_media_admin_update on storage.objects
for update to authenticated using (bucket_id='k53-learning-materials' and private.is_platform_admin())
with check (bucket_id='k53-learning-materials' and private.is_platform_admin());

drop policy if exists k53_learning_media_admin_delete on storage.objects;
create policy k53_learning_media_admin_delete on storage.objects
for delete to authenticated using (bucket_id='k53-learning-materials' and private.is_platform_admin());

commit;
