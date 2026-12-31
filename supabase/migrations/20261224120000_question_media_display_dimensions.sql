alter table public.question_media add column if not exists display_width integer not null default 100;
alter table public.question_media add column if not exists display_height integer;
alter table public.question_media add constraint question_media_display_width_range check (display_width between 10 and 100);
alter table public.question_media add constraint question_media_display_height_range check (display_height is null or display_height between 80 and 1200);
