begin;
alter table public.question_media add column if not exists caption text;
grant select, insert, update, delete on public.question_media to authenticated;
commit;