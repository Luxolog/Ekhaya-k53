import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../scripts/render-migrations/009_assignment_attempt_release_binding.sql", import.meta.url), "utf8");
const verify = await readFile(new URL("../scripts/render-migrations/009_assignment_attempt_release_binding_verify.sql", import.meta.url), "utf8");

test("009 pins assignment and attempt records to release IDs", () => {
  assert.match(migration, /learner_test_assignments[\s\S]*add column if not exists release_id/);
  assert.match(migration, /learner_test_attempts[\s\S]*add column if not exists release_id/);
  assert.match(migration, /enforce_assignment_release_binding/);
  assert.match(migration, /Assignment test_id must match its release test_id/);
  assert.match(migration, /enforce_attempt_release_binding/);
  assert.match(migration, /Attempt must match assignment school, learner, test and release/);
});

test("009 binds learner answer rows to immutable release question and option", () => {
  assert.match(migration, /release_question_id uuid references k53_app\.builder_test_release_questions/);
  assert.match(migration, /release_option_id uuid references k53_app\.builder_test_release_options/);
  assert.match(migration, /enforce_release_answer_ownership/);
  assert.match(migration, /Answer question and option must belong to the attempt release/);
});

test("009 verification checks new columns and binding triggers without writes", () => {
  assert.match(verify, /assignment release_id missing/);
  assert.match(verify, /attempt release_id missing/);
  assert.match(verify, /answer release_question_id missing/);
  assert.match(verify, /answer release_option_id missing/);
  assert.match(verify, /learner_assignment_release_binding_trg/);
  assert.match(verify, /learner_attempt_release_binding_trg/);
  assert.match(verify, /learner_answer_release_ownership_trg/);
  assert.doesNotMatch(verify.toLowerCase(), /\b(insert|update|delete|alter|drop|create)\s+(table|index|trigger|function|schema|policy)/);
});
