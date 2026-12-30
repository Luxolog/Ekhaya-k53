import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
test("Render migration 011 captures immutable submitted result history",()=>{
 const sql=fs.readFileSync(path.resolve("scripts/render-migrations/011_immutable_learner_result_history.sql"),"utf8");
 assert.match(sql,/learner_test_attempt_results/);
 assert.match(sql,/unique references k53_app\.learner_test_attempts\(id\)/);
 assert.match(sql,/pass_mark_percent/);
 assert.match(sql,/test_title_snapshot/);
 assert.match(sql,/release_number/);
 assert.match(sql,/passed = \(score_percent >= pass_mark_percent\)/);
 assert.match(sql,/after update of status on k53_app\.learner_test_attempts/);
 assert.match(sql,/old\.status <> 'in_progress' or new\.status <> 'submitted'/);
 assert.match(sql,/Learner result history is immutable/);
 assert.match(sql,/Result history must match a submitted attempt/);
 assert.match(sql,/on delete restrict/);
});
