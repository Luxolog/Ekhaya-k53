import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaSchoolRouter } from "./render-qa-school-routes.mjs";

test("school router exposes membership endpoints protected by session and school-role checks", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rowCount: 0, rows: [] }), release() {} }) };
  const router = createRenderQaSchoolRouter(pool);
  const routes = router.stack.filter(layer => layer.route).map(layer => ({
    path: layer.route.path, methods: { ...layer.route.methods },
  }));
  assert.deepEqual(routes, [
    { path: "/", methods: { get: true } },
    { path: "/:schoolId/members", methods: { get: true } },
    { path: "/:schoolId/invitations", methods: { post: true } },
    { path: "/:schoolId/members/:userId", methods: { patch: true } },
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
  assert.ok(router.stack[2].route.stack.length > 1);
});

test("school invitation endpoint fails closed until verified token acceptance is implemented", async () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }), connect: async () => ({ query: async () => ({ rowCount: 0, rows: [] }), release() {} }) };
  const router = createRenderQaSchoolRouter(pool);
  const invite = router.stack.find(layer => layer.route?.path === "/:schoolId/invitations");
  assert.ok(invite);
  const handler = invite.route.stack.at(-1).handle;
  let statusCode = 200;
  let payload;
  const res = { status(code) { statusCode = code; return this; }, json(value) { payload = value; return this; } };
  await handler({}, res);
  assert.equal(statusCode, 501);
  assert.equal(payload.error, "verified_invitation_flow_not_implemented");
});


test("membership update protects the last active school admin", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-school-routes.mjs", import.meta.url), "utf8");
  const route = source.slice(source.indexOf('router.patch("/:schoolId/members/:userId"'));
  assert.match(route, /select id from k53_app\.schools where id = \$1 for update/);
  assert.match(route, /cannot_remove_last_active_admin/);
  assert.match(route, /role = 'admin' and status = 'active'/);
});
