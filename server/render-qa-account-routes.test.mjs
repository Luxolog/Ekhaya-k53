import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaAccountRouter } from "./render-qa-account-routes.mjs";

test("account router exposes read-only account/school routes plus protected logout", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const router = createRenderQaAccountRouter(pool);
  assert.equal(typeof router, "function");
  assert.ok(Array.isArray(router.stack));
  const paths = router.stack.filter(layer => layer.route)
    .map(layer => ({ path: layer.route.path, methods: { ...layer.route.methods } }));
  assert.deepEqual(paths, [
    { path: "/me", methods: { get: true } },
    { path: "/schools", methods: { get: true } },
    { path: "/logout", methods: { post: true } },
  ]);
});

test("account router session middleware precedes all endpoint handlers", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const router = createRenderQaAccountRouter(pool);
  assert.ok(router.stack.length >= 4);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});
