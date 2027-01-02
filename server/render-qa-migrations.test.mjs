import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("scripts/render-migrations");
const migrationFiles = fs.readdirSync(root).filter(name => /^\d{3}_/.test(name) && name.endsWith(".sql") && !name.includes(".test.sql") && !name.includes("_verify") && !name.includes("_preflight")).sort();

test("Render QA migration files are sequential, scoped, present and transactional", () => {
  assert.deepEqual(migrationFiles, [
    "001_builder_domain_schema.sql",
    "002_identity_school_sessions.sql",
    "003_learner_assignments_schema.sql",
    "004_learner_attempts_schema.sql",
    "005_attempt_answer_integrity.sql",
    "006_published_test_and_assignment_history_lock.sql",
    "007_school_content_scope_and_categories.sql",
    "008_immutable_test_release_snapshots.sql",
    "009_assignment_attempt_release_binding.sql",
    "010_attempt_submission_scoring_lock.sql",
    "011_immutable_learner_result_history.sql",
    "012_native_render_auth.sql",
    "013_study_manual_and_learner_activity.sql",
    "014_unique_pending_school_invitations.sql",
  ]);
  for (const name of migrationFiles) {
    const sql = fs.readFileSync(path.join(root, name), "utf8");
    assert.match(sql, /k53_app\./, name);
    // SQL migrations may have descriptive -- comments before BEGIN.
    assert.match(sql, /\bbegin;/i, name);
    assert.match(sql, /commit;\s*$/i, name);
    assert.doesNotMatch(sql, /drop database|truncate .* cascade/i, name);
    assert.doesNotMatch(sql, /supabase\.com|auth\.users/i, name);
  }
});

test("builder creator IDs must resolve to persisted Render users", () => {
  const sql = fs.readFileSync(path.join(root, "002_identity_school_sessions.sql"), "utf8");
  assert.match(sql, /builder_tests_created_by_user_fk/);
  assert.match(sql, /builder_questions_created_by_user_fk/);
  assert.match(sql, /references k53_app\.users\(id\) on delete restrict/i);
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
});

test("Render QA schema apply requires explicit full-parity or scoped core-workflow confirmation", () => {
  const runner = fs.readFileSync(path.resolve("scripts/render-k53-migrate.mjs"), "utf8");
  assert.match(runner, /K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED === "YES"/);
  assert.match(runner, /K53_RENDER_QA_CORE_WORKFLOW_CONFIRMED === "YES"/);
  assert.match(runner, /if \(apply && !dryRun && !schemaParityConfirmed && !coreWorkflowQaConfirmed\)/);
  assert.match(runner, /CORE WORKFLOW QA ONLY/);
  assert.match(runner, /Full Supabase parity is NOT confirmed/);
});

test("scoped core workflow QA profile names included and excluded capabilities", () => {
  const profile = fs.readFileSync(path.resolve("docs/RENDER_K53_CORE_WORKFLOW_QA_PROFILE.md"), "utf8");
  for (const phrase of [
    "Native Render account registration",
    "Create a school",
    "Create draft tests",
    "Publish a test",
    "assign a published release",
    "server-derived score",
    "Cross-school denial",
    "PDF/Word/CSV import",
    "private media",
    "Full parity with every Supabase migration",
  ]) assert.match(profile.toLowerCase(), new RegExp(phrase.toLowerCase()));
});
