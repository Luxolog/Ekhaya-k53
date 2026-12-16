begin;
-- Let authenticated clients reach only the admin operations protected by RLS.
grant insert, update, delete on public.content_categories to authenticated;
grant insert on public.content_versions to authenticated;
grant update (title, notes) on public.content_versions to authenticated;
grant insert on public.test_templates to authenticated;
grant insert, delete on public.test_template_questions to authenticated;

drop policy if exists content_versions_admin_insert on public.content_versions;
create policy content_versions_admin_insert on public.content_versions
for insert to authenticated with check (private.is_platform_admin() and status='draft');

drop policy if exists test_templates_admin_insert on public.test_templates;
create policy test_templates_admin_insert on public.test_templates
for insert to authenticated with check (private.is_platform_admin() and status='draft');

-- Content status transitions remain RPC-controlled so checks cannot be skipped by direct table updates.
revoke update(status) on public.content_versions from authenticated;
revoke update(status) on public.questions from authenticated;
revoke update(status) on public.test_templates from authenticated;

commit;