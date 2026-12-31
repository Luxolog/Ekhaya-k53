import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("school question editor stays focused on question prompt and multiple-choice answers", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(dashboard.includes("Question / prompt"));
  assert.ok(dashboard.includes("Correct answer"));
  assert.ok(dashboard.includes("p_explanation:null"));
  assert.ok(!dashboard.includes("Explanation (optional)"));
  assert.ok(!dashboard.includes("setExplanation"));
});

test("school question creation requires category and code and saves options through protected RPC", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(dashboard.includes("k53_school_create_question"));
  assert.ok(dashboard.includes("p_school_id:school.id"));
  assert.ok(dashboard.includes("p_options:options"));
  assert.ok(dashboard.includes("Fill answer options in order without leaving gaps."));
  assert.ok(dashboard.includes("Choose exactly one correct answer."));
});


test("school question bank exposes safe edit action and saves changes via school-scoped update RPC", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const migration = await read("supabase/migrations/20261217130000_k53_school_content_authoring_rpcs.sql");
  assert.ok(dashboard.includes("k53_school_update_question"), "school dashboard should call the school-owned edit RPC");
  assert.ok(dashboard.includes("Edit question"), "saved draft questions should have an edit control");
  assert.ok(migration.includes("create or replace function public.k53_school_update_question"));
  assert.ok(migration.includes("private.can_manage_school(p_school_id)"));
  assert.ok(migration.includes("school_id=p_school_id"));
  assert.ok(migration.includes("status='draft'"), "editing must reset question to draft for review");
});
