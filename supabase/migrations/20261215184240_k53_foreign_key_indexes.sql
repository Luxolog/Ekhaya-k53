begin;

create index if not exists idx_content_versions_created_by on public.content_versions(created_by);
create index if not exists idx_k53_question_import_batches_imported_by on public.k53_question_import_batches(imported_by);
create index if not exists idx_platform_audit_events_actor_user_id on public.platform_audit_events(actor_user_id);
create index if not exists idx_question_media_question_id on public.question_media(question_id);
create index if not exists idx_questions_category_id on public.questions(category_id);
create index if not exists idx_questions_created_by on public.questions(created_by);
create index if not exists idx_schools_owner_user_id on public.schools(owner_user_id);
create index if not exists idx_test_answers_question_id on public.test_answers(question_id);
create index if not exists idx_test_answers_question_selected_option on public.test_answers(question_id,selected_option_id);
create index if not exists idx_test_sessions_content_version_id on public.test_sessions(content_version_id);
create index if not exists idx_test_sessions_test_template_id on public.test_sessions(test_template_id);
create index if not exists idx_test_template_questions_question_id on public.test_template_questions(question_id);
create index if not exists idx_test_templates_category_id on public.test_templates(category_id);
create index if not exists idx_test_templates_content_version_id on public.test_templates(content_version_id);
create index if not exists idx_test_templates_created_by on public.test_templates(created_by);

commit;