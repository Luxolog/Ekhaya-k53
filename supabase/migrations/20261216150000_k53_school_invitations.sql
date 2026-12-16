begin;

-- Secure school invitations. Apply only as part of the approved K53 release.
create table if not exists public.school_invitations (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 email text not null,
 role text not null check (role in ('school_admin','instructor','learner')),
 token_hash text not null unique,
 status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
 expires_at timestamptz not null default (now()+interval '7 days'),
 accepted_at timestamptz,
 revoked_at timestamptz,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 constraint school_invitations_email_lower check(email=lower(trim(email)))
);
create index if not exists school_invitations_school_created_idx on public.school_invitations(school_id,created_at desc);
create index if not exists school_invitations_pending_email_idx on public.school_invitations(lower(email)) where status='pending';
alter table public.school_invitations enable row level security;
drop policy if exists school_invitations_manager_read on public.school_invitations;
create policy school_invitations_manager_read on public.school_invitations for select to authenticated
using(private.can_manage_school(school_id) or private.is_platform_admin());
revoke all on public.school_invitations from anon, authenticated;
grant select on public.school_invitations to authenticated;

-- Prevent duplicate live invitations for the same school and email.
create unique index if not exists school_invitations_one_pending_email
on public.school_invitations(school_id,email) where status='pending';

commit;
