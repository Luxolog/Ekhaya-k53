import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const learner = readFileSync(new URL('../src/LearnerPortal.jsx', import.meta.url), 'utf8');
const school = readFileSync(new URL('../src/SchoolDashboard.jsx', import.meta.url), 'utf8');
const instructor = readFileSync(new URL('../src/InstructorWorkspace.jsx', import.meta.url), 'utf8');
const assignment = readFileSync(new URL('../supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql', import.meta.url), 'utf8');
const rls = readFileSync(new URL('../supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql', import.meta.url), 'utf8');
const acceptance = readFileSync(new URL('../supabase/tests/k53_first_school_first_student_test_acceptance.sql', import.meta.url), 'utf8');

test('learner can start or resume assigned school test via protected RPC', () => {
  assert.match(learner, /k53_start_or_resume_school_test_session/);
  assert.match(learner, /k53_get_test_answer_drafts/);
  assert.match(assignment, /k53_start_school_test_session/);
  assert.match(assignment, /has not been assigned to you/);
});

test('question and option images are signed from private content storage and displayed in attempt', () => {
  assert.match(learner, /question_media/);
  assert.match(learner, /option_id/);
  assert.match(learner, /createSignedUrl\(item\.storage_path,3600\)/);
  assert.match(learner, /display_url/);
  assert.match(rls, /question_media_read_published_or_admin/);
});

test('learner answers are persisted as drafts and submission is server-scored', () => {
  assert.match(learner, /k53_save_test_answer_draft/);
  assert.match(learner, /Please answer every question before submitting/);
  assert.match(learner, /k53_submit_test/);
  assert.match(learner, /k53_get_test_review/);
  assert.match(acceptance, /k53_submit_test/);
  assert.match(acceptance, /score_percent/);
  assert.match(acceptance, /test_submissions/);
});

test('learner history reads persisted submissions and instructor/school views show performance', () => {
  assert.match(learner, /from\('test_submissions'\)/);
  assert.match(school, /from\('test_submissions'\)/);
  assert.match(school, /test_sessions!inner\(school_id\)/);
  assert.match(instructor, /school_instructor_learners/);
  assert.match(instructor, /test_sessions!inner\(school_id\)/);
  assert.match(instructor, /score_percent/);
  assert.match(instructor, /Recent test activity/);
});

test('school and instructor performance queries enforce school/assigned learner scope', () => {
  assert.match(school, /\.eq\('test_sessions\.school_id',school\.id\)/);
  assert.match(instructor, /\.eq\('school_id',school\.id\)/);
  assert.match(instructor, /\.eq\('instructor_user_id',user\.id\)/);
  assert.match(instructor, /\.in\('learner_user_id',ids\)/);
});


test('school-assigned learner test uses exam-style progress header and displays question and option images', () => {
  assert.match(learner, /test-player-exam-layout/);
  assert.match(learner, /test-exit-link/);
  assert.match(learner, /test-exam-heading/);
  assert.match(learner, /Question \{currentQuestionIndex\+1\} of \{orderedQuestions\.length\}/);
  assert.match(learner, /\(\(currentQuestionIndex\+1\)\/Math\.max\(orderedQuestions\.length,1\)\*100\)\+'%'/);
  assert.match(learner, /currentQuestion\.question_media/);
  assert.match(learner, /opt\.question_media/);
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.test-player-exam-layout \.answer-option\{min-height:72px/);
  assert.match(styles, /max-height:420px/);
  assert.match(styles, /@media\(max-width:650px\)/);
});
