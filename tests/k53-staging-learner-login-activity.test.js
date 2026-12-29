import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('learner login event is recorded through membership-validated RPC',async()=>{
 const portal=await read('src/LearnerPortal.jsx');
 const migration=await read('supabase/migrations/20261225100000_k53_learner_login_activity.sql');
 assert.match(portal,/k53_record_learner_login/);
 assert.match(portal,/login activity|learner login/i);
 assert.match(migration,/learner_activity_events/);
 assert.match(migration,/sm\.role='learner'/);\n assert.match(migration,/sm\.status='active' and s\.status='active'/);
 assert.match(migration,/grant execute on function public\.k53_record_learner_login\(uuid\) to authenticated/);
});
test('school dashboard reads activity for its own active learners',async()=>{
 const dashboard=await read('src/SchoolDashboard.jsx');
 assert.match(dashboard,/learner_activity_events/);
 assert.match(dashboard,/eq\('school_id',school\.id\)/);
 assert.match(dashboard,/Learner login activity/);
});
test('learner dashboard login RPC is triggered by authenticated learner identity',async()=>{
 const portal=await read('src/LearnerPortal.jsx');
 assert.match(portal,/user\?\.id/);
 assert.match(portal,/branding\?\.school_id/);
});
