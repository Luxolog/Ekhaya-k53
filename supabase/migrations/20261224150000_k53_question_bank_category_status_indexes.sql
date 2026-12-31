-- Speed up platform content manager's category/status counts and school-scoped question lookup.
begin;
create index if not exists idx_questions_category_status_created
  on public.questions(category_id, status, created_at desc);
create index if not exists idx_questions_school_version_category_status
  on public.questions(school_id, content_version_id, category_id, status);
commit;
