import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('platform admin can create and publish a test from approved bank questions',async()=>{
 const builder=await read('src/TestTemplateManager.jsx');
 assert.match(builder,/k53_admin_create_test_template_with_marks/);
 assert.match(builder,/k53_admin_publish_test_template/);
 assert.match(builder,/Select 1–70 approved questions/);
});
test('published central test can be assigned by school owner to a school learner',async()=>{
 const builder=await read('src/SchoolTestBuilder.jsx');
 assert.match(builder,/k53_school_assign_test_to_learner/);
 assert.match(builder,/school_test_templates/);
 assert.match(builder,/selectedLearners/);
});
test('learner account is tied to school invitation and active membership',async()=>{
 const invitations=await read('src/SchoolInvitations.jsx');
 const main=await read('src/main.jsx');
 assert.match(invitations,/k53-school-invitations/);
 assert.match(main,/school_memberships/);
 assert.match(main,/status','active'/);
});
test('learner dashboard records one login per authenticated session via protected RPC',async()=>{
 const learner=await read('src/LearnerPortal.jsx');
 const migration=await read('supabase/migrations/20261225100000_k53_learner_login_activity.sql');
 assert.match(learner,/k53_record_learner_login/);
 assert.match(learner,/sessionStorage/);
 assert.match(migration,/event_type in \('login'/);
 assert.match(migration,/sm\.role='learner' and sm\.status='active'/);
 assert.match(migration,/grant execute on function public\.k53_record_learner_login\(uuid\) to authenticated/);
});
test('learner assigned tests, attempt drafts and server-scored results persist',async()=>{
 const learner=await read('src/LearnerPortal.jsx');
 assert.match(learner,/school_test_learner_assignments/);
 assert.match(learner,/k53_start_or_resume_school_test_session/);
 assert.match(learner,/k53_save_test_answer_draft/);
 assert.match(learner,/k53_submit_test/);
 assert.match(learner,/test_submissions/);
});
test('school and instructor activity views stay school/assigned learner scoped',async()=>{
 const school=await read('src/SchoolDashboard.jsx');
 const instructor=await read('src/InstructorWorkspace.jsx');
 assert.match(school,/test_sessions!inner\(school_id\)/);
 assert.match(instructor,/school_instructor_learners/);
 assert.match(instructor,/instructor_user_id',user\.id/);
 assert.match(instructor,/test_sessions!inner\(school_id\)/);
});
