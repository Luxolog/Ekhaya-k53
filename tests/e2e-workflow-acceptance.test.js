import test from 'node:test';
import assert from 'node:assert/strict';

const MAX_TEST_QUESTIONS = 70;
const MIN_PUBLISH_QUESTIONS = 65;

function validateTestDraft({ title, questionIds, durationMinutes, passMarkPercent }) {
  const errors = [];
  if (!String(title || '').trim()) errors.push('Test title is required.');
  if (!Array.isArray(questionIds) || questionIds.length < 1) errors.push('At least one question is required.');
  if (Array.isArray(questionIds) && questionIds.length > MAX_TEST_QUESTIONS) errors.push('A test cannot contain more than 70 questions.');
  if (Array.isArray(questionIds) && new Set(questionIds).size !== questionIds.length) errors.push('Duplicate questions are not allowed.');
  if (!Number.isFinite(Number(durationMinutes)) || Number(durationMinutes) < 1 || Number(durationMinutes) > 240) errors.push('Duration must be between 1 and 240 minutes.');
  if (!Number.isFinite(Number(passMarkPercent)) || Number(passMarkPercent) < 1 || Number(passMarkPercent) > 100) errors.push('Pass mark must be between 1 and 100%.');
  return errors;
}

function validatePublish({ status, questionCount, contentVersionPublished, allQuestionsApproved, hasAnswerKeys }) {
  const errors = [];
  if (status !== 'draft') errors.push('Only draft tests can be published.');
  if (!contentVersionPublished) errors.push('Content version must be published first.');
  if (questionCount < MIN_PUBLISH_QUESTIONS || questionCount > MAX_TEST_QUESTIONS) errors.push('Published test must contain 65–70 questions.');
  if (!allQuestionsApproved) errors.push('Every test question must be approved.');
  if (!hasAnswerKeys) errors.push('Every question must have a verified answer key.');
  return errors;
}

function learnerCanSeeTest({ testStatus, schoolAssigned, learnerAssigned, schoolMembershipActive }) {
  return testStatus === 'published' && schoolAssigned && learnerAssigned && schoolMembershipActive;
}

test('draft requires title and at least one question', () => {
  assert.ok(validateTestDraft({ title: '', questionIds: [], durationMinutes: 30, passMarkPercent: 80 }).length);
  assert.deepEqual(validateTestDraft({ title: 'First test', questionIds: ['q1'], durationMinutes: 30, passMarkPercent: 80 }), []);
});

test('test selection cannot exceed 70 and cannot include duplicate IDs', () => {
  assert.ok(validateTestDraft({ title: 'First', questionIds: Array.from({ length: 71 }, (_, i) => 'q' + i), durationMinutes: 30, passMarkPercent: 80 }).some(x => x.includes('70')));
  assert.ok(validateTestDraft({ title: 'First', questionIds: ['q1', 'q1'], durationMinutes: 30, passMarkPercent: 80 }).some(x => x.includes('Duplicate')));
});

test('publish requires a published content version, approved questions, keys and 65–70 items', () => {
  assert.deepEqual(validatePublish({ status: 'draft', questionCount: 65, contentVersionPublished: true, allQuestionsApproved: true, hasAnswerKeys: true }), []);
  assert.ok(validatePublish({ status: 'draft', questionCount: 1, contentVersionPublished: true, allQuestionsApproved: true, hasAnswerKeys: true }).length);
  assert.ok(validatePublish({ status: 'draft', questionCount: 65, contentVersionPublished: false, allQuestionsApproved: true, hasAnswerKeys: true }).length);
});

test('learner cannot see a draft, unassigned test or inactive school membership', () => {
  assert.equal(learnerCanSeeTest({ testStatus: 'draft', schoolAssigned: true, learnerAssigned: true, schoolMembershipActive: true }), false);
  assert.equal(learnerCanSeeTest({ testStatus: 'published', schoolAssigned: true, learnerAssigned: false, schoolMembershipActive: true }), false);
  assert.equal(learnerCanSeeTest({ testStatus: 'published', schoolAssigned: true, learnerAssigned: true, schoolMembershipActive: false }), false);
  assert.equal(learnerCanSeeTest({ testStatus: 'published', schoolAssigned: true, learnerAssigned: true, schoolMembershipActive: true }), true);
});
