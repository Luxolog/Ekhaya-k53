-- School-specific K53 content ownership and school status RPC
-- Apply only to the dedicated Ekhaya K53 Supabase project after review.
begin;

-- Existing central Ekhaya content remains unassigned (school_id NULL).
-- New school-owned content can be authored independently by each tenant.
alter table public.questions add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.test_templates add column if not exists school_id uuid references public.schools(id) on delete cascade;

create index if not exists idx_questions_school_version_category
  on public.questions(school_id, content_version_id, category_id, status);
create index if not exists idx_test_templates_school_status
  on public.test_templates(school_id, status);

-- Preserve the current central platform-admin policies, and add tenant manager
-- policies that only allow reading/writing records assigned to their own school.
drop policy if exists questions_school_manager_manage on public.questions;
create policy questions_school_manager_manage on public.questions
for all to authenticated
using (school_id is not null and private.can_manage_school(school_id))
with check (school_id is not null and private.can_manage_school(school_id));

drop policy if exists test_templates_school_manager_manage on public.test_templates;
create policy test_templates_school_manager_manage on public.test_templates
for all to authenticated
using (school_id is not null and private.can_manage_school(school_id))
with check (school_id is not null and private.can_manage_school(school_id));

-- School managers can view only their own assigned question content, while
-- learners continue to see approved questions through published versions.
drop policy if exists questions_read_published_or_admin on public.questions;
create policy questions_read_published_or_admin on public.questions
for select to authenticated
using (
  private.is_platform_admin()
  or (school_id is not null and private.can_manage_school(school_id))
  or (status = 'approved' and exists (
    select 1 from public.content_versions v
    where v.id = questions.content_version_id and v.status = 'published'
  ))
);

drop policy if exists test_templates_read_published_or_admin on public.test_templates;
create policy test_templates_read_published_or_admin on public.test_templates
for select to authenticated
using (
  private.is_platform_admin()
  or (school_id is not null and private.can_manage_school(school_id))
  or status = 'published'
);

-- Restore the status-management RPC called by the current Driving Schools UI.
-- PostgreSQL cannot change a function's OUT/return type via CREATE OR REPLACE.
-- Remove the prior version in this migration before defining the row-returning RPC.
drop function if exists public.k53_admin_set_school_status(uuid,text);

create or replace function public.k53_admin_set_school_status(
  p_school_id uuid,
  p_status text
)
returns public.schools
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school public.schools;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  if p_status not in ('pending','active','suspended','closed') then
    raise exception 'Invalid school status';
  end if;
  update public.schools
  set status = p_status, updated_at = now()
  where id = p_school_id
  returning * into v_school;
  if not found then raise exception 'School not found'; end if;
  insert into public.platform_audit_events(actor_user_id,event_type,entity_type,entity_id,details)
  values(auth.uid(),'school.status_changed','school',p_school_id,jsonb_build_object('status',p_status));
  return v_school;
end;
$$;

revoke all on function public.k53_admin_set_school_status(uuid,text) from public, anon;
grant execute on function public.k53_admin_set_school_status(uuid,text) to authenticated;

commit;
