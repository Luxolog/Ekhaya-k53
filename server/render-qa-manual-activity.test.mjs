import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("study manual is school scoped and only published chapters are visible to learners",()=>{
 const source=fs.readFileSync(new URL("../server/render-qa-manual-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/requireSchoolRole\(pool,\["owner","admin","instructor","learner"\]\)/);
 assert.match(source,/\(\$2::boolean or is_published=true\)/);
 assert.match(source,/where school_id=\$5 and id=\$6/);
 assert.match(source,/requireSchoolRole\(pool,\["owner","admin"\]\)/);
});
test("learner activity is recorded by authenticated server identity and scoped to active school membership",()=>{
 const source=fs.readFileSync(new URL("../server/render-qa-activity-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/req\.k53Actor\.userId/);
 assert.match(source,/m\\.role='learner'/);\n assert.match(source,/s\\.status='active' and u\\.account_status='active'/);\n assert.match(source,/serialized\\.length>8192/);\n assert.match(source,/active_learner_membership_required/);
 assert.match(source,/where school_id=\$1 and learner_user_id=\$2/);
 assert.match(source,/requireSchoolRole\(pool,\["owner","admin","instructor"\]\)/);
});
test("Render QA migration creates constrained manual and activity tables with tenant indexes",()=>{
 const sql=fs.readFileSync(new URL("../scripts/render-migrations/013_study_manual_and_learner_activity.sql",import.meta.url),"utf8");
 assert.match(sql,/create table if not exists k53_app\.school_study_manual/);
 assert.match(sql,/create table if not exists k53_app\.learner_activity_events/);
 assert.match(sql,/event_type in \('login','dashboard_open','test_started','test_submitted','manual_open','chapter_completed'\)/);
 assert.match(sql,/school_id,learner_user_id,event_at desc/);
});
test("native Render login records login activity after verified authentication",()=>{
 const source=fs.readFileSync(new URL("../server/render-native-auth-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/insert into k53_app\.learner_activity_events/);
 assert.match(source,/render_qa_login/);
});
