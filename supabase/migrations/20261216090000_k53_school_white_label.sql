-- School-specific white-label branding and custom-domain registry.
-- Applied only when the combined K53 feature release is approved.

alter table public.schools
  add column if not exists contact_email text,
  add column if not exists contact_phone text;

create table if not exists public.school_domains (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  domain text not null unique,
  verification_token text not null default ('ekhaya-k53=' || encode(gen_random_bytes(18), 'hex')),
  status text not null default 'pending' check (status in ('pending','verified','failed','disabled')),
  verified_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_domains_domain_format check (
    domain = lower(domain) and domain !~ '[/ :]' and length(domain) between 4 and 253
  )
);

create index if not exists school_domains_school_id_idx on public.school_domains(school_id);
create index if not exists school_domains_status_idx on public.school_domains(status);

alter table public.school_domains enable row level security;

drop policy if exists school_domains_select_manager on public.school_domains;
create policy school_domains_select_manager on public.school_domains
for select to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin());

drop policy if exists school_domains_insert_manager on public.school_domains;
create policy school_domains_insert_manager on public.school_domains
for insert to authenticated
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and status = 'pending'
  and verified_at is null
  and created_by = (select auth.uid())
);

drop policy if exists school_domains_update_manager on public.school_domains;
create policy school_domains_update_manager on public.school_domains
for update to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin())
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and (
    status = 'pending'
    or private.is_platform_admin()
  )
);

drop policy if exists school_domains_delete_manager on public.school_domains;
create policy school_domains_delete_manager on public.school_domains
for delete to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin());

-- Public lookup intentionally returns only the published visual identity for a verified
-- domain; it never exposes memberships, learner data, or school administration fields.
create or replace function public.k53_get_school_branding_by_domain(p_domain text)
returns table (
  school_id uuid,
  school_name text,
  logo_url text,
  primary_color text,
  secondary_color text,
  accent_color text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         s.name,
         nullif(s.branding->>'logo_url',''),
         coalesce(nullif(s.branding->>'primary_color',''), '#0b1726'),
         coalesce(nullif(s.branding->>'secondary_color',''), '#16a477'),
         coalesce(nullif(s.branding->>'accent_color',''), '#e4f6ef')
  from public.school_domains d
  join public.schools s on s.id = d.school_id
  where d.domain = lower(trim(p_domain))
    and d.status = 'verified'
    and s.status = 'active'
  limit 1;
$$;

revoke all on function public.k53_get_school_branding_by_domain(text) from public;
grant execute on function public.k53_get_school_branding_by_domain(text) to anon, authenticated;

-- Publicly readable school logos; uploads and mutations remain school-manager-only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('k53-school-branding', 'k53-school-branding', true, 2097152, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists k53_school_logo_public_read on storage.objects;
create policy k53_school_logo_public_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'k53-school-branding');

drop policy if exists k53_school_logo_manager_insert on storage.objects;
create policy k53_school_logo_manager_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'k53-school-branding'
  and (private.can_manage_school(((storage.foldername(name))[1])::uuid) or private.is_platform_admin())
);

drop policy if exists k53_school_logo_manager_update on storage.objects;
create policy k53_school_logo_manager_update on storage.objects
for update to authenticated
using (
  bucket_id = 'k53-school-branding'
  and (private.can_manage_school(((storage.foldername(name))[1])::uuid) or private.is_platform_admin())
)
with check (
  bucket_id = 'k53-school-branding'
  and (private.can_manage_school(((storage.foldername(name))[1])::uuid) or private.is_platform_admin())
);

drop policy if exists k53_school_logo_manager_delete on storage.objects;
create policy k53_school_logo_manager_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'k53-school-branding'
  and (private.can_manage_school(((storage.foldername(name))[1])::uuid) or private.is_platform_admin())
);
