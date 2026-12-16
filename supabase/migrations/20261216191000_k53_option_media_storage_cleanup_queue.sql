-- Persist option-image Storage cleanup work in the same transaction that removes an option.
-- Storage objects are deleted by an authenticated platform-admin client after the RPC commits.
begin;

create table if not exists private.k53_option_media_storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  constraint k53_option_media_cleanup_path_scope
    check (storage_path like ('questions/' || question_id::text || '/%'))
);

revoke all on private.k53_option_media_storage_cleanup from public, anon, authenticated;

create or replace function private.k53_queue_option_media_storage_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.k53_option_media_storage_cleanup(question_id,storage_path)
  select m.question_id,m.storage_path
  from public.question_media m
  where m.question_id=old.question_id
    and m.option_id=old.id
    and m.storage_path like ('questions/' || old.question_id::text || '/%')
  on conflict(storage_path) do nothing;
  return old;
end;
$$;

revoke all on function private.k53_queue_option_media_storage_cleanup() from public,anon,authenticated;

drop trigger if exists k53_queue_option_media_storage_cleanup on public.question_options;
create trigger k53_queue_option_media_storage_cleanup
before delete on public.question_options
for each row execute function private.k53_queue_option_media_storage_cleanup();

create or replace function public.k53_admin_list_pending_option_media_cleanup(p_question_id uuid)
returns table(id uuid,question_id uuid,storage_path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  return query
    select q.id,q.question_id,q.storage_path
    from private.k53_option_media_storage_cleanup q
    where p_question_id is null or q.question_id=p_question_id
    order by q.created_at,q.id;
end;
$$;

create or replace function public.k53_admin_complete_option_media_cleanup(p_cleanup_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode='42501';
  end if;
  delete from private.k53_option_media_storage_cleanup where id=p_cleanup_id;
end;
$$;

revoke all on function public.k53_admin_list_pending_option_media_cleanup(uuid) from public,anon;
revoke all on function public.k53_admin_complete_option_media_cleanup(uuid) from public,anon;
grant execute on function public.k53_admin_list_pending_option_media_cleanup(uuid) to authenticated;
grant execute on function public.k53_admin_complete_option_media_cleanup(uuid) to authenticated;

commit;
