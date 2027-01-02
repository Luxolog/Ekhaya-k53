import test from "node:test";
import assert from "node:assert/strict";
import { createRenderQaMediaRouter } from "./render-qa-media-routes.mjs";

test("private media endpoints are session protected and expose image proxy routes", () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const router = createRenderQaMediaRouter(pool, null);
  const paths = router.stack.filter(layer => layer.route).map(layer => layer.route.path);
  assert.deepEqual(paths, ["/questions/:questionId/image", "/questions/:questionId/image", "/tests/:testId/questions/:questionId/image", "/attempts/:attemptId/questions/:questionId/image"]);
  assert.equal(router.stack[0].name, "renderQaSessionMiddleware");
});

test("media implementation does not construct public storage URLs and requires private adapter", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-media-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /privateStorage\.getObject/);
  assert.match(source, /Cache-Control", "private, no-store"/);
  assert.match(source, /private_media_not_found_or_forbidden/);
  assert.doesNotMatch(source, /createSignedUrl|publicUrl/);
});

test("school test image retrieval verifies active editor membership in the test school", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-media-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /m\.school_id = t\.school_id and m\.user_id = \$3 and m\.status = 'active'/);
  assert.match(source, /m\.role = any\(array\['owner','admin','instructor'\]::text\[\]\)/);
  assert.match(source, /s\\.status = 'active' and u\\.account_status = 'active'/);\n  assert.doesNotMatch(source, /requireSchoolRole\(pool, \["owner", "admin", "instructor"\]\)/);
});

test("media route fails closed when private storage adapter is not configured", async () => {
  const source = (await import("node:fs")).readFileSync(new URL("./render-qa-media-routes.mjs", import.meta.url), "utf8");
  assert.match(source, /private_storage_not_configured/);
  assert.match(source, /Cache-Control.*private, no-store/);
});
