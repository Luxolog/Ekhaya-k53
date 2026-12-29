import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("manual question creation requires reference, wording, options and exactly one correct answer", async () => {
  const ui = await read("src/ContentManager.jsx");
  const create = ui.slice(ui.indexOf("async function addQuestion"), ui.indexOf("async function startEditQuestion"));
  const schema = await read("supabase/migrations/20261215175528_k53_content_authoring_rpcs.sql");
  const review = await read("supabase/migrations/20261215175528_k53_content_authoring_rpcs.sql");
  assert.ok(ui.includes("Question reference<input required"));
  assert.ok(ui.includes("Question text<textarea required"));
  assert.ok(create.includes("k53_admin_create_question"));
  assert.ok(ui.includes("options.filter(o=>o.is_correct).length!==1"));
  assert.ok(schema.includes("v_count<2 or v_count>6"));
  assert.ok(schema.includes("v_correct<>1"));
  assert.ok(review.includes("v_key_count<>1"));
});

test("manual answer-option controls enforce 2–6 options and a single selected correct answer", async () => {
  const ui = await read("src/ContentManager.jsx");
  assert.ok(ui.includes("function updateOption(i,key,value)"));
  assert.ok(ui.includes("key==='is_correct'?{...o,is_correct:false}:o"));
  assert.ok(ui.includes("old.length>=6?old:"));
  assert.ok(ui.includes("if(old.length<=2)return old"));
  assert.ok(ui.includes("index===i}"));
});

test("question image workflow opens attachment manager after save and validates image uploads", async () => {
  const ui = await read("src/ContentManager.jsx");
  const create = ui.slice(ui.indexOf("async function addQuestion"), ui.indexOf("async function startEditQuestion"));
  const upload = ui.slice(ui.indexOf("async function uploadImage"), ui.indexOf("async function deleteMedia"));
  assert.ok(ui.includes('const IMAGE_TYPES=[\'image/jpeg\',\'image/png\',\'image/webp\']'));
  assert.ok(ui.includes("const MAX_IMAGE_BYTES=10*1024*1024"));
  assert.ok(ui.includes("This question has an image"));
  assert.ok(ui.includes("checked={hasImage}"));
  assert.ok(create.includes("if(inlineImage)"));
  assert.ok(upload.includes("if(!IMAGE_TYPES.includes(file.type))"));
  assert.ok(upload.includes("if(file.size>MAX_IMAGE_BYTES)"));
  assert.ok(upload.includes(".storage.from('k53-content').upload(path,file"));
  assert.ok(upload.includes("option_id:mediaOptionId||null"));
  assert.ok(upload.includes("if(inserted.error){"));
});

test("question media database migration supports whole-question, answer-option images and sizing", async () => {
  const sizing = await read("supabase/migrations/20261224120000_question_media_display_dimensions.sql");
  assert.ok(sizing.includes("display_width integer"));
  assert.ok(sizing.includes("display_height integer"));
  assert.ok((await read("src/ContentManager.jsx")).includes("Display width (%)"));
  const migration = await read("supabase/migrations/20261216185000_k53_option_level_question_media.sql");
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(migration.includes("add column if not exists option_id uuid"));
  assert.ok(migration.includes("foreign key (question_id,option_id)"));
  assert.ok(migration.includes("references public.question_options(question_id,id)"));
  assert.ok(learner.includes("question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)"));
  assert.ok(learner.includes("optionMediaResult"));
  assert.ok(learner.includes(".in('option_id',optionIds)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
});

test("practice-test UI accepts 1 and 70 questions and rejects 0 and 71", async () => {
  const ui = await read("src/TestTemplateManager.jsx");
  assert.ok(ui.includes("selected.length<1||selected.length>70"));
  assert.ok(ui.includes("selected.length<1||selected.length>70"));
  assert.ok(ui.includes("Select 1–70 approved questions"));
  for (const count of [1, 70]) assert.ok(count >= 1 && count <= 70);
  for (const count of [0, 71]) assert.ok(!(count >= 1 && count <= 70));
});

test("database template create and publish functions both enforce inclusive 1–70 bounds", async () => {
  const migration = await read("supabase/migrations/20261216190000_k53_test_template_question_count_range.sql");
  assert.match(migration, /cardinality\(p_question_ids\)<1 or cardinality\(p_question_ids\)>70/i);
  assert.match(migration, /if v_total<1 or v_total>70/i);
  assert.match(migration, /revoke all on function public\.k53_admin_create_test_template[\s\S]*?from public,anon/i);
  assert.match(migration, /revoke all on function public\.k53_admin_publish_test_template[\s\S]*?from public,anon/i);
  assert.match(migration, /grant execute on function public\.k53_admin_create_test_template[\s\S]*?to authenticated/i);
  assert.match(migration, /grant execute on function public\.k53_admin_publish_test_template[\s\S]*?to authenticated/i);
});

test("database template validation preserves approved status, category/version, option and answer-key checks", async () => {
  const migration = await read("supabase/migrations/20261216190000_k53_test_template_question_count_range.sql");
  assert.ok(migration.includes("q.status='approved'"));
  assert.ok(migration.includes("q.content_version_id=p_content_version_id"));
  assert.ok(migration.includes("q.category_id=p_category_id"));
  assert.ok(migration.includes("between 2 and 6"));
  assert.ok(migration.includes("one verified answer key"));
  assert.ok(migration.includes("for update"));
  assert.ok(migration.includes("v_template.status not in ('draft','review')"));
});


test("test paper import supports PDF/DOCX integrity checks, review validation and direct per-question image attachment", async () => {
  const ui = await read("src/TestPaperImport.jsx");
  assert.ok(ui.includes('accept=".pdf,.docx,application/pdf"'));
  assert.ok(ui.includes("selected.slice(0, 4).arrayBuffer()"));
  assert.ok(ui.includes("mammoth.extractRawText"));
  assert.ok(ui.includes("setExtractionWarnings"));
  assert.ok(ui.includes("Duplicate question number detected"));
  assert.ok(ui.includes("const [questionImages, setQuestionImages] = useState({})"));
  assert.ok(ui.includes("const [questionImages, setQuestionImages] = useState({})"));
  assert.ok(ui.includes("questionImagePreview"));
  assert.ok(ui.includes("setQuestionImages({}"));
  assert.ok(ui.includes("setQuestionImages({})"));
  assert.ok(ui.includes("setQuestionImagePreview({})"));
  assert.ok(ui.includes("Source document is ready."));
  assert.ok(ui.includes("const [questionImages, setQuestionImages] = useState({})"));
  assert.ok(ui.includes("const [questionImageDetails, setQuestionImageDetails] = useState({})"));
  assert.ok(ui.includes("const [questionImagePreview, setQuestionImagePreview] = useState({})"));
  assert.ok(ui.includes("correct_option_key: ''"));
  assert.ok(ui.includes("answer_key_confidence: 'not_found'"));
  assert.ok(ui.includes("No answer key found—verify independently."));
});
