import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("test paper import accepts real 2–6 option questions without inventing answers", async () => {
  const importer = await read("src/TestPaperImport.jsx");
  const migration = await read("supabase/migrations/20261224130000_k53_imported_question_drafts_support_two_to_six_options.sql");
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  assert.ok(importer.includes("options.length < 2"));
  assert.ok(importer.includes("options"));
  assert.ok(importer.includes("correct_option_key"));
  assert.ok(migration.includes("k53_admin_create_imported_question_draft"));
  assert.ok(migration.includes("Question reference and prompt are required"));
  assert.ok(migration.includes("Options must contain consecutive A–F labels exactly once"));
  assert.ok(migration.includes("Verified correct answer must match one of the supplied options"));
  assert.ok(importer.includes("review_flags"));
  assert.ok(importer.includes("const [questionImages, setQuestionImages] = useState({})"));
  assert.ok(importer.includes("Review before saving or approving"));
  assert.ok(importer.includes("questionImages"));
  assert.ok(importer.includes("options.length < 2"));
  assert.ok(importer.includes("option_key: option.key"));\n  assert.ok(importer.includes("option_text: segment.slice"));
  assert.ok(importer.includes("No answer key found—verify independently."));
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
  assert.ok(importer.includes("Generate questions"));
  assert.ok(importer.includes("Click Generate again to resume at the failed batch."));
  assert.ok(importer.includes("regeneration_prompt: aiPrompt.trim()"));
  assert.ok(importer.includes("Review before saving or approving."));
  assert.ok(importer.includes("Review wording, answer keys and diagrams; save only after owner verification."));
  assert.ok(edge.includes("administrator's task instructions determine whether to extract faithfully or regenerate/rewrite questions"));
  assert.ok(edge.includes("create new or revised question wording/options that are based on the source"));
  assert.ok(edge.includes("correct_option must always be null"));
});
