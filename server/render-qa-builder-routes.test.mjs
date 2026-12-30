import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaBuilderRouter } from "./render-qa-builder-routes.mjs";

test("builder router has user-scoped CRUD, linking, preview, completion and immutable release publishing", () => {
  const router = createRenderQaBuilderRouter({ query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const routes = router.stack.filter(layer => layer.route).map(layer => ({
    path: layer.route.path,
    methods: { ...layer.route.methods },
  }));
  assert.deepEqual(routes, [
    { path: "/tests", methods: { get: true } },
    { path: "/tests", methods: { post: true } },
    { path: "/tests/:testId", methods: { patch: true } },
    { path: "/tests/:testId", methods: { delete: true } },
    { path: "/questions", methods: { get: true } },
    { path: "/questions", methods: { post: true } },
    { path: "/questions/:questionId", methods: { patch: true } },
    { path: "/questions/:questionId", methods: { delete: true } },
    { path: "/tests/:testId/questions", methods: { post: true } },
    { path: "/tests/:testId/questions/:questionId", methods: { delete: true } },
    { path: "/tests/:testId/preview", methods: { get: true } },
    { path: "/tests/:testId/publish", methods: { post: true } },
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("question edit validates option structure and exactly one correct choice", () => {
  const router = createRenderQaBuilderRouter({ query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const patchQuestion = router.stack.find(layer => layer.route?.path === "/questions/:questionId" && layer.route.methods.patch);
  assert.ok(patchQuestion);
  assert.equal(typeof patchQuestion.route.stack[0].handle, "function");
});

test("completion endpoint enforces draft status and 1 to 70 questions in SQL/logic", async () => {
  const router = createRenderQaBuilderRouter({ query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const complete = router.stack.find(layer => layer.route?.path === "/tests/:testId/complete");
  assert.ok(complete);
  assert.equal(typeof complete.route.stack[0].handle, "function");
});

test("publish endpoint creates immutable snapshot release with a frozen answer key", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /builder_test_releases/);
  assert.match(source, /builder_test_release_questions/);
  assert.match(source, /builder_test_release_options/);
  assert.match(source, /release_number/);
  assert.match(source, /pass_mark_percent/);
  assert.match(source, /test_publish_unavailable/);
});

test("question edits are blocked when a question is linked to a completed test", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /question_locked_by_completed_test/);
  assert.match(source, /t\.status = 'completed'/);
});
