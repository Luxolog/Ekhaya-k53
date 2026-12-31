import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const migration = await readFile(new URL("../supabase/migrations/20261217130000_k53_school_content_authoring_rpcs.sql", import.meta.url), "utf8");
test("school-created test code remains exactly as entered and duplicate code is rejected per school", () => {
 assert.ok(migration.includes("where school_id=p_school_id and code=trim(p_code)"));
 assert.ok(migration.includes("This test code already exists in your school. Choose a different code."));
 assert.ok(migration.includes("values(p_school_id,p_content_version_id,p_category_id,trim(p_code),trim(p_title)"));
 assert.ok(!migration.includes("'S-'||replace(p_school_id::text,'-','')||'-'||trim(p_code)"));
});
