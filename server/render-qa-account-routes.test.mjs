import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaAccountRouter } from "./render-qa-account-routes.mjs";

test("account router exports a router without adding unauthenticated account mutation routes", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const router = createRenderQaAccountRouter(pool);
  assert.equal(typeof router, "function");
  assert.ok(Array.isArray(router.stack));
  const paths = router.stack
    .filter(layer => layer.route)
    .map(layer => ({ path: layer.route.path, methods: layer.route.methods }));
  assert.deepEqual(paths, [
    { path: "/me", methods: { get: true } },
    { path: "/schools", methods: { get: true } },
  ]);
});

test("account router is session-protected before endpoint handlers", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const router = createRenderQaAccountRouter(pool);
  assert.ok(router.stack.length >= 3);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});
