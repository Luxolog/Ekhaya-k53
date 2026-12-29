import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const builderPath = new URL('../src/SchoolTestBuilder.jsx', import.meta.url);
const migrationPath = new URL('../supabase/migrations/20261229130000_k53_atomic_school_test_publish_and_assign.sql', import.meta.url);

test('school test publish UI uses the atomic publish-and-assign RPC, not separate writes', async () => {
  const source = await readFile(builderPath, 'utf8');
  assert.match(source, /k53_school_publish_test_and_assign_learners/);
  assert.doesNotMatch(source, /from\('school_test_templates'\)\.insert\(\{school_id:school\.id,test_template_id:id,assigned_by:user\.user\.id\}\)/);
  assert.doesNotMatch(source, /for\(const learnerId of selectedLearners\).*k53_school_assign_test_to_learner/s);
});

test('atomic publish RPC publishes before linking and assigning within one transaction', async () => {
  const source = await readFile(migrationPath, 'utf8');
  const publish = source.indexOf('perform public.k53_school_publish_test(p_school_id,p_test_template_id)');
  const link = source.indexOf('insert into public.school_test_templates');
  const assignment = source.indexOf('perform public.k53_school_assign_test_to_learner(');
  assert.ok(source.trimStart().startsWith('--'));
  assert.match(source, /begin;[\s\S]*create or replace function public\.k53_school_publish_test_and_assign_learners/);
  assert.ok(publish >= 0 && publish < link && link < assignment, 'publish must precede association and learner assignment');
  assert.match(source, /if auth\.uid\(\) is null or not private\.can_manage_school\(p_school_id\)/);
  assert.match(source, /Duplicate learner selections are not allowed/);
  assert.match(source, /grant execute on function public\.k53_school_publish_test_and_assign_learners\(uuid,uuid,uuid\[\]\) to authenticated/);
  assert.match(source, /commit;/);
});
