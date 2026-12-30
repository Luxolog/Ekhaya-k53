import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const authRoute = await readFile(new URL("./render-qa-auth-routes.mjs", import.meta.url), "utf8");
const api = await readFile(new URL("./render-qa-api.mjs", import.meta.url), "utf8");

test("Render QA auth exchange verifies Supabase token server-side", () => {
  assert.match(authRoute, /supabase\.auth\.getUser\(accessToken\)/);
  assert.match(authRoute, /email_confirmed_at/);
  assert.match(authRoute, /identity\.id/);
  assert.match(authRoute, /identity_mapping_conflict/);
  assert.match(authRoute, /createSession\(pool, localUserId/);
  assert.match(authRoute, /provider_subject/);
  assert.doesNotMatch(authRoute, /req\.body\.(userId|email|role|schoolId)/);
});

test("Render QA API mounts auth exchange but remains database-target guarded", () => {
  assert.match(api, /target !== "render-qa"/);
  assert.match(api, /createRenderQaAuthRouter/);
  assert.match(api, /app\.use\("\/api\/auth", createRenderQaAuthRouter\(pool\)\)/);
  assert.match(api, /ekhaya_k53_qa_db/);
});

test("Render QA identity exchange protects transaction connection acquisition", () => {
  assert.match(authRoute, /let client;\s*let localUserId;\s*try \{\s*client = await pool\.connect\(\);\s*await client\.query\("begin"\);/);
  assert.match(authRoute, /if \(client\) await client\.query\("rollback"\)\.catch\(\(\) => \{\}\)/);
  assert.match(authRoute, /client\?\.release\(\)/);
});
