import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('platform navigation exposes overview, schools, content, tests, versions and learners with matching workspaces', async () => {
  const app = await read('src/main.jsx');
  for (const section of ['overview', 'schools', 'content', 'tests', 'versions', 'learners']) {
    assert.ok(app.includes(`id: '${section}'`), `missing navigation section: ${section}`);
  }
  for (const workspace of ['Overview', 'Driving schools', 'Question bank', 'TestBuilderZero', 'Content versions', 'Learners']) {
    assert.ok(app.includes(workspace), `missing workspace/control: ${workspace}`);
  }
  assert.ok(app.includes('setSection('), 'navigation click handler should update the selected workspace');
});

test('school dashboard reads membership, tests and results only within current school scope', async () => {
  const school = await read('src/SchoolDashboard.jsx');
  assert.ok(school.includes(".eq('school_id',school.id)"), 'membership and school content queries must bind school id');
  assert.ok(school.includes(".eq('test_sessions.school_id',school.id)"), 'results must filter by owning school');
  assert.ok(school.includes('canOperate&&<SchoolTestBuilder'), 'inactive/non-manager school must not get operational test controls');
  assert.ok(school.includes('canManage&&row.role!==\'school_owner\''), 'school owner role must remain protected from UI role changes');
});

test('instructor dashboard is restricted to explicitly assigned learners and the selected school', async () => {
  const instructor = await read('src/InstructorWorkspace.jsx');
  assert.ok(instructor.includes("from('school_instructor_learners')"), 'instructor scope must originate from learner assignments');
  assert.ok(instructor.includes(".eq('instructor_user_id',user.id)"), 'assignment query must bind signed-in instructor');
  assert.ok(instructor.includes(".eq('school_id',school.id)"), 'assignment query must bind current school');
  assert.ok(instructor.includes(".in('learner_user_id',ids)"), 'assessment data must be limited to assigned learner ids');
  assert.ok(instructor.includes('test_sessions!inner(school_id)'), 'result joins must include school scope');
});

test('school isolation has a disposable PostgreSQL two-tenant negative acceptance test in CI', async () => {
  const sql = await read('supabase/tests/k53_first_school_first_student_test_acceptance.sql');
  const workflow = await read('.github/workflows/ci.yml');
  for (const denial of [
    'school A learner can read school B membership',
    'school A learner can read school B test',
    'school A learner can read school B assignment',
    'school A learner started school B test',
    'school A owner can read school B test'
  ]) assert.ok(sql.includes(denial), `missing cross-tenant denial: ${denial}`);
  assert.ok(workflow.includes('scripts/k53-ci-postgres-contracts.sh'), 'CI must replay migrations and execute SQL tenant acceptance');
  const harness = await read('scripts/k53-ci-postgres-contracts.sh');
  assert.ok(harness.includes('k53_first_school_first_student_test_acceptance.sql'), 'CI harness must include the two-school isolation acceptance');
});

test('learner and school workspaces expose core navigation and action controls with disabled/loading safeguards', async () => {
  const learner = await read('src/LearnerPortal.jsx');
  const school = await read('src/SchoolDashboard.jsx');
  const builder = await read('src/SchoolTestBuilder.jsx');
  for (const control of ['Edit profile', 'Start practice test', 'Previous', 'Next question', 'Finish and submit', 'Sign out']) {
    assert.ok(learner.includes(control), `missing learner control: ${control}`);
  }
  for (const control of ['Branding & school settings', 'Refresh', 'Assign learner', 'Recent learner results']) {
    assert.ok(school.includes(control), `missing school control: ${control}`);
  }
  for (const control of ['Create school test draft', 'Publish & assign', 'Assign published test']) {
    assert.ok(builder.includes(control), `missing test builder control: ${control}`);
  }
  assert.ok(learner.includes('disabled={submitting||savingAnswer||remaining<=0||answered!==orderedQuestions.length}'), 'submit must be blocked until complete and valid');
  assert.ok(learner.includes('setError('), 'learner workflow must surface actionable error states');
});
