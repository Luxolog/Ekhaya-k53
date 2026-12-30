-- Read-only verification for Render QA migration 002 identity/membership schema.
do $$
declare
  required_tables text[] := array[
    'users','auth_identities','sessions','schools','school_memberships','invitations','audit_events'
  ];
  item text;
begin
  foreach item in array required_tables loop
    if not exists (
      select 1 from information_schema.tables
      where table_schema='k53_app' and table_name=item and table_type='BASE TABLE'
    ) then
      raise exception 'Missing identity/security table k53_app.%', item;
    end if;
  end loop;

  if not exists (
    select 1 from pg_indexes where schemaname='k53_app' and indexname='sessions_active_token_idx'
  ) then raise exception 'Missing active session lookup index'; end if;

  if not exists (
    select 1 from pg_indexes where schemaname='k53_app' and indexname='school_memberships_user_status_idx'
  ) then raise exception 'Missing membership user/status index'; end if;

  if not exists (
    select 1 from pg_constraint c
      join pg_class t on t.oid=c.conrelid
      join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='k53_app' and t.relname='school_memberships'
      and c.contype='u'
  ) then raise exception 'Missing membership uniqueness constraint'; end if;

  raise notice 'Identity/session/school schema verification passed. This does not prove API auth or tenant enforcement.';
end $$;
