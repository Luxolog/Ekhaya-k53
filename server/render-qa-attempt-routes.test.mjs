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
  assert.match(source, /release_status in \\('published','retired'\\)/);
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
