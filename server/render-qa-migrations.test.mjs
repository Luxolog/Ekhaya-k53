import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("scripts/render-migrations");
const migrationFiles = fs.readdirSync(root).filter(name => /^\d{3}_/.test(name) && name.endsWith(".sql") && !name.includes("_verify") && !name.includes("_preflight")).sort();

test("Render QA migration files are sequential, scoped and present", () => {
  assert.deepEqual(migrationFiles, [
    "001_builder_domain_schema.sql",
    "002_identity_school_sessions.sql",
    "003_learner_assignments_schema.sql",
    "004_learner_attempts_schema.sql",
    "005_attempt_answer_integrity.sql",
    "006_published_test_and_assignment_history_lock.sql",
  ]);
  for (const name of migrationFiles) {
    const sql = fs.readFileSync(path.join(root, name), "utf8");
    assert.match(sql.trimStart(), /^begin;/i, name);
    assert.match(sql.trimEnd(), /commit;$/i, name);
    assert.equal((sql.match(/^begin;/gim) ?? []).length, 1, name);
    assert.equal((sql.match(/^commit;/gim) ?? []).length, 1, name);
    assert.match(sql, /k53_app\./, name);
    assert.doesNotMatch(sql, /drop database|truncate .* cascade/i, name);
    assert.doesNotMatch(sql, /supabase\.com|auth\.users/i, name);
  }
});

test("migration runner and API health enforce exact QA database role identity", () => {
  const runner = fs.readFileSync(path.resolve("scripts/render-k53-migrate.mjs"), "utf8");
  const api = fs.readFileSync(path.resolve("server/render-qa-api.mjs"), "utf8");
  assert.match(runner, /identity\.rows\[0\]\.db !== "ekhaya_k53_qa_db"/);
  assert.match(runner, /identity\.rows\[0\]\.usr !== "ekhaya_k53_qa_db_user"/);
  assert.match(api, /result\.rows\[0\]\.database_name !== "ekhaya_k53_qa_db"/);
  assert.match(api, /result\.rows\[0\]\.database_user !== "ekhaya_k53_qa_db_user"/);
});

test("Render QA SQL protects attempt tuple and answer-option ownership", () => {
  const sql = fs.readFileSync(path.join(root, "005_attempt_answer_integrity.sql"), "utf8");
  assert.match(sql, /learner_attempts_one_active_per_assignment_idx/);
  assert.match(sql, /enforce_attempt_assignment_context/);
  assert.match(sql, /enforce_answer_option_question/);
});

test("completed test content, links and assignment history are locked", () => {
  const sql = fs.readFileSync(path.join(root, "006_published_test_and_assignment_history_lock.sql"), "utf8");
  assert.match(sql, /prevent_published_test_question_mutation/);
  assert.match(sql, /prevent_completed_test_link_mutation/);
  assert.match(sql, /prevent_assignment_reset_after_attempt/);
  assert.match(sql, /builder_test_question_completed_lock_trg/);
  assert.equal((sql.match(/create or replace function k53_app\.prevent_assignment_reset_after_attempt\(/g) ?? []).length, 1);
  assert.match(sql, /as \$\$[\s\S]*?begin[\s\S]*?end;[\s\S]*?\$\$;/);
});
