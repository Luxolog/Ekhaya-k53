import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("test paper import accepts real 2–6 option questions without inventing answers", async () => {
  const importer = await read("src/TestPaperImport.jsx");
  const migration = await read("supabase/migrations/20261224130000_k53_imported_question_drafts_support_two_to_six_options.sql");
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  assert.ok(importer.includes("q.options.length < 2 || q.options.length > 6"));
  assert.ok(importer.includes("q.options.length < 2 || q.options.length > 6"));
  assert.ok(importer.includes("admin_verified"), "import answer keys require explicit admin verification");
  assert.ok(importer.includes("k53_admin_find_question_duplicates"));
  assert.ok(importer.includes("review_flags"));
  assert.ok(importer.includes("questionImages[q.id]"));
  assert.ok(importer.includes("Remove question"));
  assert.ok(importer.includes("Add option (max 6)"));
  assert.ok(importer.includes("Remove option"));
  assert.ok(importer.includes("Answer key: unverified"));
  assert.ok(migration.includes("v_count<2 or v_count>6"));
  assert.ok(migration.includes("v_expected:=array(select chr(64+n) from generate_series(1,v_count) n)"));
  assert.ok(migration.includes("return v_question_id"));
  assert.ok(edge.includes("correct_option: key"));
  assert.ok(edge.includes("const key = null"));
  assert.ok(edge.includes("questions.slice(0, 200)"));
});

test("document import draft RPC validates consecutive options and preserves tenant-safe admin gate", async () => {
  const migration = await read("supabase/migrations/20261224130000_k53_imported_question_drafts_support_two_to_six_options.sql");
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("auth.uid()"));
  assert.ok(migration.includes("content_versions v where v.id=p_content_version_id and v.status in ('draft','review')"));
  assert.ok(migration.includes("content_categories c where c.id=p_category_id and c.is_active"));
  assert.ok(migration.includes("v_seen<>v_expected"));
  assert.ok(migration.includes("status,created_by"));
  assert.ok(migration.includes("'draft',auth.uid()"));
  assert.ok(migration.includes("p_correct_option_key"));
  assert.ok(migration.includes("revoke all on function"));
});

test("admin can generate and regenerate source-grounded question drafts with revised instructions", async () => {
  const importer = await read("src/TestPaperImport.jsx");
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  assert.ok(importer.includes("const [sourceBody, setSourceBody] = useState(null)"));
  assert.ok(importer.includes("setSourceBody(body)"));
  assert.ok(importer.includes("async function generateQuestions()"));
  assert.ok(importer.includes("Generate questions from source"));
  assert.ok(importer.includes("regeneration_prompt: aiPrompt.trim()"), "updated instructions are sent when regenerating source drafts");
  assert.ok(importer.includes("regeneration_prompt: aiPrompt.trim()"));
  assert.ok(importer.includes("Save final reviewed draft"));
  assert.ok(importer.includes("Review/edit the output, then save the final draft"));
  assert.ok(edge.includes("administrator's task instructions determine whether to extract faithfully or regenerate/rewrite questions"));
  assert.ok(edge.includes("create new or revised question wording/options that are based on the source"));
  assert.ok(edge.includes("correct_option must always be null"));
});
