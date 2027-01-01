import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaLearnerRouter } from "./render-qa-learner-routes.mjs";

test("learner router exposes roster, assignment and own-assignment endpoints", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rowCount: 0, rows: [] }), release() {} }) };
  const router = createRenderQaLearnerRouter(pool);
  const routes = router.stack.filter(layer => layer.route).map(layer => layer.route.path);
  assert.deepEqual(routes, ["/:schoolId/learners", "/:schoolId/learners", "/:schoolId/learners/:learnerId/assignments", "/:schoolId/assignments", "/me/assignments"]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
  assert.ok(router.stack[1].route.stack.length > 1);
  assert.ok(router.stack[2].route.stack.length > 1);
});

test("assignment endpoint is transaction-oriented and validates completed test / learner membership", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /begin/);
  assert.match(source, /role = 'learner' and status = 'active'/);
  assert.match(source, /status = 'completed'/);
  assert.match(source, /builder_test_releases/);
  assert.match(source, /release_id/);
  assert.match(source, /release_number/);
  assert.match(source, /release_status = 'published'/);
  assert.match(source, /learner\.test\.assigned/);
});

test("learner assignment feed is pinned to the assignment's immutable release snapshot", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/join k53_app.builder_test_releases r on r.id = a.release_id/);
 assert.match(source,/r.title_snapshot as title/);
 assert.match(source,/a.release_id, r.release_number/);
 assert.match(source,/r.question_count, r.pass_mark_percent/);
 assert.match(source,/r\.release_status in \('published','retired'\)/);
 assert.match(source,/a.learner_user_id = \$1 and a.status in \('assigned','started'\)/);
 assert.match(source,/r.test_id = a.test_id/);
});


test("assignment conflict cannot reset started status or switch release after a learner begins", async () => {
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/where learner_test_assignments\.status = 'assigned'/);
 assert.match(source,/not exists \(\s+select 1 from k53_app\.learner_test_attempts a\s+where a\.assignment_id = learner_test_assignments\.id/);
});

test("learner enrollment uses native Render email verification, not a legacy provider identity", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-learner-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /u\.email_verified_at is not null/);
  assert.doesNotMatch(source, /join k53_app\.auth_identities i on i\.user_id = u\.id/);
});
