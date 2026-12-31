import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaAttemptRouter } from "./render-qa-attempt-routes.mjs";

test("attempt router exposes start, question retrieval, answer save, submit and history", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rowCount: 0, rows: [] }), release() {} }) };
  const router = createRenderQaAttemptRouter(pool);
  const paths = router.stack.filter(layer => layer.route).map(layer => Object.keys(layer.route.methods)[0] + " " + layer.route.path);
  assert.deepEqual(paths, [
    "post /:assignmentId/start",
    "get /:attemptId/questions",
    "get /:attemptId/answers",
    "put /:attemptId/answers",
    "post /:attemptId/submit",
    "get /me/history",
    "get /me/results",
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("attempt source delivers immutable release content and delegates scoring to trusted database routine", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /builder_test_release_options/);
  assert.match(source, /release_question_id/);
  assert.match(source, /release_option_id/);
  assert.match(source, /submit_learner_test_attempt/);
  assert.match(source, /on conflict \(attempt_id, release_question_id\) where release_question_id is not null do update/);
  assert.match(source, /if \(!submitted\.rowCount\)/);
  assert.match(source, /release_status in \('published','retired'\)/);
  assert.doesNotMatch(source, /json_build_object\([^\n]*is_correct/);
  assert.match(source, /where a\.learner_user_id = \$1/);
});

test("learner results query is scoped to authenticated actor and frozen result snapshots", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/from k53_app\.learner_test_attempt_results/);
 assert.match(source,/where learner_user_id = \$1/);
 assert.match(source,/test_title_snapshot/);
 assert.match(source,/pass_mark_percent/);
 assert.match(source,/learner_results_unavailable/);
});

test("learner answer writes reject empty, oversized, malformed and duplicate question payloads", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/req.body.answers.length > 70/);
 assert.match(source,/req.body.answers.length === 0/);
 assert.match(source,/invalid_or_duplicate_answer_item/);
 assert.match(source,/seenQuestions\.has\(answer\.questionId\)/);
 assert.match(source,/answer_not_in_test/);
 assert.match(source,/unnest\(\$2::uuid\[\], \$3::uuid\[\]\) as input\(question_id, option_id\)/);
 assert.match(source,/q.id = input.question_id and q.release_id = \$1/);
 assert.match(source,/o.id = input.option_id and o.release_question_id = q.id/);
});

test("closed attempts cannot be reopened for question viewing or answer writes", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/attempt\.rows\[0\]\.status !== "in_progress"/);
 assert.match(source,/where a.id = \$1 and a.learner_user_id = \$2 and a.status = 'in_progress'/);
 assert.match(source,/x\.release_id = a\.release_id[\s\S]*for update of a/);
 assert.match(source,/attempt_closed/);
});

test("submission remains actor-bound and database computes result; API does not accept client score fields", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/where a\.id = \$1 and a\.learner_user_id = \$2 and a\.status = 'in_progress'[\s\S]*x\.release_id = a\.release_id[\s\S]*for update of a/);
 assert.match(source,/submit_learner_test_attempt\(\$1\)/);
 assert.match(source,/correct_count, total_count, score_percent, passed/);
 assert.doesNotMatch(source,/req.body.(correct_count|score_percent|passed|correct|total_count)/);
});

test("empty and malformed learner answer payloads are rejected before database connection", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 const route=source.slice(source.indexOf('router.put("/:attemptId/answers"'),source.indexOf('router.post("/:attemptId/submit"'));
 assert.ok(route.indexOf('req.body.answers.length === 0') < route.indexOf('pool.connect()'));
 assert.ok(route.indexOf('invalid_or_duplicate_answer_item') < route.indexOf('pool.connect()'));
 assert.doesNotMatch(route,/await client\.query\("rollback"\);\s*return res\.status\(400\)\.json\(\{ error: "answers_required" \}\)/);
});

test("database submission integrity failures return conflict while unexpected errors remain service unavailable", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 const route=source.slice(source.indexOf('router.post("/:attemptId/submit"'),source.indexOf('router.get("/me/history"'));
 assert.match(route,/error\?\.code === "23514"/);
 assert.match(route,/status\(409\)\.json\(\{ error: "attempt_submission_rejected" \}\)/);
 assert.match(route,/status\(503\)\.json\(\{ error: "attempt_submit_unavailable" \}\)/);
 assert.match(route,/await client\.query\("rollback"\)\.catch\(\(\) => \{\}\)/);
});

test("attempt transaction routes catch connection failures and safely release optional clients", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs",import.meta.url),"utf8");
 for (const routeStart of [
   'router.post("/:assignmentId/start"',
   'router.put("/:attemptId/answers"',
   'router.post("/:attemptId/submit"',
 ]) {
   const start=source.indexOf(routeStart);
   assert.notEqual(start,-1);
   const route=source.slice(start,source.indexOf("\n  router.",start+10));
   assert.match(route,/let client;/);
   assert.ok(route.indexOf("try {") < route.indexOf("client = await pool.connect()"));
   assert.match(route,/client\?\.release\(\)/);
 }
});
