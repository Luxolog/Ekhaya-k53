-- Allow a diagram or sign image to belong to a specific answer option.
-- Existing question-level media remains supported when option_id is null.
begin;

alter table public.question_media
  add column if not exists option_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='question_media_question_option_fkey'
      and conrelid='public.question_media'::regclass
  ) then
    alter table public.question_media
      add constraint question_media_question_option_fkey
      foreign key (question_id,option_id)
      references public.question_options(question_id,id)
      on delete cascade;
  end if;
end;
$$;

create index if not exists question_media_option_id_idx
  on public.question_media(option_id)
  where option_id is not null;

commit;
