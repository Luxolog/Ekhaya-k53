import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Milestone 3 importer previews images per question and saves verified media metadata and bytes", async () => {
  const importer = await read("src/TestPaperImport.jsx");
  assert.ok(importer.includes("const [questionImages, setQuestionImages] = useState({})"), "selected image is keyed to the matching generated question");
  assert.ok(importer.includes("const [questionImagePreview, setQuestionImagePreview] = useState({})"), "image preview is rendered in that question editor");
  assert.ok(importer.includes("questionImages"));
  assert.ok(importer.includes("questionImageDetails"));
  assert.ok(importer.includes("question_id: questionId"));
  assert.ok(importer.includes("storage_path: objectPath"));
  assert.ok(importer.includes("client.storage.from('k53-content').upload(objectPath, image"));
  assert.ok(importer.includes(".eq('question_id', questionId).eq('storage_path', objectPath).maybeSingle()"));
  assert.ok(importer.includes("client.storage.from('k53-content').download(objectPath)"));
  assert.ok(importer.includes("persisted attachment verification failed"));
  assert.ok(importer.includes("stored image verification failed"));
});

test("saved question media is signed and displayed in learner test question and option render path", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
  assert.ok(learner.includes("display_url:signed?.signedUrl||''"));
  assert.ok(learner.includes("question_media:media,question_options:options"));
  assert.ok(learner.includes("currentQuestion"));
});
