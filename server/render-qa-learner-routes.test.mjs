import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaLearnerRouter } from "./render-qa-learner-routes.mjs";

test("learner router exposes roster, assignment and own-assignment endpoints", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rowCount: 0, rows: [] }), release() {} }) };
  const router = createRenderQaLearnerRouter(pool);
  const routes = router.stack.filter(layer => layer.route).map(layer => layer.route.path);
  assert.deepEqual(routes, ["/:schoolId/learners", "/:schoolId/learners/:learnerId/assignments", "/me/assignments"]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
  assert.ok(router.stack[1].route.stack.length > 1);
  assert.ok(router.stack[2].route.stack.length > 1);
});

test("assignment endpoint is transaction-oriented and validates completed test / learner membership", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /begin/);
  assert.match(source, /m.role = 'learner' and m.status = 'active'/);
  assert.match(source, /status = 'completed'/);
  assert.match(source, /learner\.test\.assigned/);
  const assignmentRoute = source.slice(source.indexOf('router.post("/:schoolId/learners/:learnerId/assignments"'), source.indexOf('router.get("/me/assignments"'));
  assert.match(assignmentRoute, /s\.status = 'active'/);
  assert.match(assignmentRoute, /u\.account_status = 'active'/);
});


test("repeated assignment does not reset learner status or assignment owner", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs", import.meta.url), "utf8");
  const route = source.slice(source.indexOf('router.post("/:schoolId/learners/:learnerId/assignments"'), source.indexOf('router.get("/me/assignments"'));
  assert.match(route, /on conflict \(school_id, learner_user_id, test_id\) do nothing/);
  assert.match(route, /alreadyAssigned: true/);
  assert.doesNotMatch(route, /set status = 'assigned', assigned_by = excluded\.assigned_by/);
});
