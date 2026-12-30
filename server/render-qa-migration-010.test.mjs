import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root=path.resolve("scripts/render-migrations");
test("Render migration 010 derives and freezes results on the server",()=>{
 const sql=fs.readFileSync(path.join(root,"010_attempt_submission_scoring_lock.sql"),"utf8");
 assert.match(sql,/submit_learner_test_attempt\(p_attempt_id uuid\)/);
 assert.match(sql,/security definer/);
 assert.match(sql,/v_correct/);
 assert.match(sql,/v_release\.pass_mark_percent/);
 assert.match(sql,/Every release question must be answered exactly once/);
 assert.match(sql,/Published release question count is inconsistent/);
 assert.match(sql,/revoke all on function k53_app\.submit_learner_test_attempt\(uuid\) from public/);
 assert.match(sql,/Closed attempts are immutable/);
 assert.match(sql,/learner_answers_one_release_question_per_attempt_uq/);
 assert.match(sql,/Answers can only be changed while an attempt is in progress/);
 assert.doesNotMatch(sql,/p_score|p_correct/);
});
