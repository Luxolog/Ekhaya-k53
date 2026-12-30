import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaCategoryRouter } from "./render-qa-category-routes.mjs";

test("category router exposes list/create/update and requires a verified session", () => {
  const router = createRenderQaCategoryRouter({ query: async () => ({ rowCount: 0, rows: [] }) });
  const routes = router.stack.filter(layer => layer.route).map(layer => ({
    path: layer.route.path, methods: { ...layer.route.methods },
  }));
  assert.deepEqual(routes, [
    { path: "/", methods: { get: true } },
    { path: "/", methods: { post: true } },
    { path: "/:categoryId", methods: { patch: true } },
  ]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("category writes require active school editor membership and school-owned scope", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-category-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /status = 'active'/);
  assert.match(source, /role = any\(\$3::text\[\]\)/);
  assert.match(source, /\["owner", "admin", "instructor"\]/);
  assert.match(source, /values \(\$1, 'school_owned'/);
  assert.match(source, /where id = \$4 and school_id = \$5 and content_scope = 'school_owned'/);
  assert.match(source, /category_name_already_exists/);
});

test("category listing includes shared categories and only requested school's categories", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-category-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /content_scope = 'platform_shared' or \(\$1::uuid is not null and school_id = \$1\)/);
  assert.match(source, /school_access_denied/);
});
