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
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("attempt source keeps answer keys server-side and calculates score from stored correct options", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-attempt-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /correct\.is_correct = true/);
  assert.match(source, /selected_option_id/);
  assert.match(source, /status = 'submitted'/);
  assert.doesNotMatch(source, /json_build_object\([^\n]*is_correct/);
  assert.match(source, /where a\.learner_user_id = \$1/);
  const startRoute = source.slice(source.indexOf('router.post("/:assignmentId/start"'), source.indexOf('router.get("/:attemptId/questions"'));
  assert.match(startRoute, /m\.role = 'learner' and m\.status = 'active'/);
  assert.match(startRoute, /s\.status = 'active'/);
  assert.match(startRoute, /u\.account_status = 'active'/);
  assert.match(source, /for share of s, m, u/);
  for (const routeName of ['router.get("/:attemptId/questions"', 'router.put("/:attemptId/answers"', 'router.post("/:attemptId/submit"', 'router.get("/me/history"']) {
    const start = source.indexOf(routeName);
    assert.notEqual(start, -1);
    const next = source.indexOf('router.', start + routeName.length);
    const routeSource = source.slice(start, next === -1 ? source.length : next);
    assert.match(routeSource, /m\.status = 'active'/, routeName);
    assert.match(routeSource, /s\.status = 'active'/, routeName);
    assert.match(routeSource, /u\.account_status = 'active'/, routeName);
  }
});
