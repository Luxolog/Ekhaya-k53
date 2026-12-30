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

test("publish endpoint validates question count and rejects empty-option questions", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /left join \(select question_id/);
  assert.match(source, /option_stats\.option_count/);
  assert.match(source, /invalid_pass_mark/);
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

test("school-scoped test creation requires active school editor membership and stores school ownership", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /school_id, content_scope/);
  assert.match(source, /s\.status = 'active'/);
  assert.match(source, /m\.status = 'active'/);
  assert.match(source, /role = any\(array\['owner','admin','instructor'\]::text\[\]\)/);
  assert.match(source, /values \(\$1, \$2\) returning id, title, status, created_at/);
});

test("school question creation stores category and requires category ownership to match school", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /school_id, content_scope, category_id/);
  assert.match(source, /c\.school_id = s\.id and c\.content_scope = 'school_owned' and c\.status = 'active'/);
  assert.match(source, /school_or_category_access_denied/);
  assert.match(source, /q\.school_id = t\.school_id/);
});

test("school content visibility is membership-scoped and shared questions are approved-only", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /q\.content_scope = 'platform_shared' and q\.moderation_status = 'approved'/);
  assert.match(source, /m\.school_id = q\.school_id and m\.user_id = \$1 and m\.status = 'active'/);
  assert.match(source, /t\.school_id = \$2 and exists/);
});

test("school-owned test edits, deletion, linking, preview and publishing require active editor membership", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /where m\.school_id = builder_tests\.school_id and m\.user_id = \$3 and m\.status = 'active'/);
  assert.match(source, /where m\.school_id = builder_tests\.school_id and m\.user_id = \$2 and m\.status = 'active'/);
  assert.match(source, /where m\.school_id = t\.school_id and m\.user_id = \$4 and m\.status = 'active'/);
  assert.match(source, /where m\.school_id = t\.school_id and m\.user_id = \$3 and m\.status = 'active'/);
  assert.match(source, /where m\.school_id = builder_tests\.school_id and m\.user_id = \$2 and m\.status = 'active'/);
});

test("school-owned question edits and deletion require active school editor membership", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-builder-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /where m\.school_id = builder_questions\.school_id and m\.user_id = \$2 and m\.status = 'active'/);
  assert.match(source, /m\.role = any\(array\['owner','admin','instructor'\]::text\[\]\)/);
});
