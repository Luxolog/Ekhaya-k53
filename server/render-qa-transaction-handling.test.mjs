import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Render QA transactional routes catch connection acquisition failures", async () => {
  const files = [
    "render-qa-attempt-routes.mjs",
    "render-qa-builder-routes.mjs",
    "render-qa-school-routes.mjs",
    "render-qa-learner-routes.mjs",
  ];
  for (const file of files) {
    const source = await readFile(new URL("./" + file, import.meta.url), "utf8");
    const transactions = source.match(/let client;\s*try\s*\{\s*client\s*=\s*await pool\.connect\(\);\s*await client\.query\("begin"\);/g) ?? [];
    assert.ok(transactions.length > 0, file + " should protect transaction connection acquisition");
    assert.match(source, /client\?\.release\(\)/, file + " should release only an acquired client");
    assert.match(source, /if\s*\(\s*client\s*\)\s*await client\.query\("rollback"\)\.catch\(\(\)\s*=>\s*\{\}\);/, file + " should rollback only an acquired client");
  }
});
