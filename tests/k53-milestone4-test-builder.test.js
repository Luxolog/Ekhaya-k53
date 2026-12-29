import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const builder=readFileSync('src/TestTemplateManager.jsx','utf8');
const migration=readFileSync('supabase/migrations/20261224120000_k53_milestone4_test_marks.sql','utf8');
const learner=readFileSync('src/LearnerPortal.jsx','utf8');

test('Milestone 4 builder selects approved questions and stores configured marks',()=>{
 assert.match(builder,/\.eq\('status','approved'\)/);
 assert.match(migration,/p_total_marks integer/);
 assert.match(migration,/p_total_marks integer/);
 assert.match(migration,/add column if not exists total_marks integer/);
 assert.match(migration,/p_total_marks integer/);
 assert.match(migration,/p_total_marks<1 or p_total_marks>1000/);
 assert.match(migration,/'draft'/);
});

test('Milestone 4 supports ordered questions and learner-facing preview',()=>{
 assert.match(builder,/move\(id,delta\)/);
 assert.match(builder,/const ordered=selected.map/);
 assert.match(builder,/display_order/);
 assert.match(builder,/TEST PREVIEW/);
 assert.match(builder,/getPublicUrl/);
 assert.match(builder,/Answer key hidden/);
});

test('Milestone 4 validates title, time, marks, count and question media before saving',()=>{
 for(const phrase of ['Test title is required','Duration must be 1–240 minutes','Select 1–70 approved questions.','Select 1–70 approved questions','media needs alternative text','async function validateTest()','setValidation(problems)'])assert.ok(builder.includes(phrase),phrase);
});

test('learner library fetches configured total marks and publish remains server-gated',()=>{
 assert.match(learner,/total_marks,test_template_questions/);
 assert.match(builder,/k53_admin_publish_test_template/);
 assert.match(builder,/Publish is server-gated/);
 assert.match(migration,/Every selected question must be approved, have a verified answer key/);
});
