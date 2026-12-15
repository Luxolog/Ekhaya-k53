-- Per-school email sender identity and domain ownership verification.
-- No SMTP/API credentials are stored in the database.
begin;

create table if not exists public.school_email_settings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references public.schools(id) on delete cascade,
  sender_name text not null,
  sender_email text not null,
  reply_to_email text,
  verification_token text not null default ('ekhaya-k53-mail=' || encode(gen_random_bytes(18), 'hex')),
  domain_verified_at timestamptz,
  provider_status text not null default 'not_configured'
    check (provider_status in ('not_configured','pending','connected','failed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_email_sender_format check (sender_email = lower(sender_email) and sender_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint school_email_reply_format check (reply_to_email is null or (reply_to_email = lower(reply_to_email) and reply_to_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  constraint school_email_sender_name_length check (length(trim(sender_name)) between 2 and 100)
);
alter table public.school_email_settings enable row level security;

create or replace function private.k53_reset_school_email_verification_on_sender_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if split_part(old.sender_email, '@', 2) is distinct from split_part(new.sender_email, '@', 2) then
    new.verification_token := 'ekhaya-k53-mail=' || encode(extensions.gen_random_bytes(18), 'hex');
    new.domain_verified_at := null;
    new.provider_status := 'pending';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists k53_school_email_sender_change on public.school_email_settings;
create trigger k53_school_email_sender_change
before update of sender_email on public.school_email_settings
for each row execute function private.k53_reset_school_email_verification_on_sender_change();
drop policy if exists school_email_settings_manager_read on public.school_email_settings;
create policy school_email_settings_manager_read on public.school_email_settings
for select to authenticated using (private.can_manage_school(school_id) or private.is_platform_admin());
drop policy if exists school_email_settings_manager_insert on public.school_email_settings;
create policy school_email_settings_manager_insert on public.school_email_settings
for insert to authenticated with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and created_by=(select auth.uid())
  and domain_verified_at is null
  and provider_status='not_configured'
);
drop policy if exists school_email_settings_manager_update on public.school_email_settings;
create policy school_email_settings_manager_update on public.school_email_settings
for update to authenticated
using (private.can_manage_school(school_id) or private.is_platform_admin())
with check (
  (private.can_manage_school(school_id) or private.is_platform_admin())
  and provider_status in ('not_configured','pending','connected','failed')
);
grant select, insert on public.school_email_settings to authenticated;
revoke update on public.school_email_settings from authenticated;
grant update (sender_name, sender_email, reply_to_email, updated_at) on public.school_email_settings to authenticated;
revoke all on public.school_email_settings from anon;

commit;
