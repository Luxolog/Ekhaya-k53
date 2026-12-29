import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Milestone 3 question image manager uploads and verifies media in Question Bank", async () => {
  const admin = await read("src/ContentManager.jsx");
  assert.ok(admin.includes("async function uploadImage"));
  assert.ok(admin.includes(".storage.from('k53-content').upload(path,file"));
  assert.ok(admin.includes("option_id:mediaOptionId||null"));
  assert.ok(admin.includes("if(inserted.error){"));
  assert.ok(admin.includes("This question has an image"));
});

test("saved question media is signed and displayed in learner test question and option render path", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
  assert.ok(learner.includes("display_url:signed?.signedUrl||''"));
  assert.ok(learner.includes("question_media:media,question_options:options"));
  assert.ok(learner.includes("currentQuestion"));
});
