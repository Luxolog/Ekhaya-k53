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
  assert.ok(dashboard.includes("Fill answer options in order without leaving gaps."));\n  assert.ok(dashboard.includes("Choose exactly one correct answer."));
});
