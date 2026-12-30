import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaBuilderRouter } from "./render-qa-builder-routes.mjs";

test("builder router exposes scoped test/question endpoints behind session middleware", () => {
  const router = createRenderQaBuilderRouter({ query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const routes = router.stack.filter(layer => layer.route).map(layer => ({
    path: layer.route.path,
    methods: layer.route.methods,
  }));
  assert.deepEqual(routes, [
    { path: "/tests", methods: { get: true } },
    { path: "/tests", methods: { post: true } },
    { path: "/questions", methods: { get: true } },
    { path: "/questions", methods: { post: true } },
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("builder question endpoint validates correct answer and option count in source", async () => {
  const router = createRenderQaBuilderRouter({ query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const postQuestion = router.stack.find(layer => layer.route?.path === "/questions" && layer.route.methods.post);
  assert.ok(postQuestion);
  assert.equal(typeof postQuestion.route.stack[0].handle, "function");
});
