import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../scripts/render-migrations/007_school_content_scope_and_categories.sql", import.meta.url), "utf8");
const verify = await readFile(new URL("../scripts/render-migrations/007_school_content_scope_and_categories_verify.sql", import.meta.url), "utf8");

test("migration 007 is transaction-wrapped and adds explicit school/shared scope", () => {
  assert.match(migration.trim().toLowerCase(), /^--[\s\S]*begin;/);
  assert.match(migration.trim().toLowerCase(), /commit;$/);
  assert.match(migration, /builder_tests[\s\S]*content_scope/);
  assert.match(migration, /builder_questions[\s\S]*content_scope/);
  assert.match(migration, /platform_shared/);
  assert.match(migration, /school_owned/);
  assert.match(migration, /builder_tests_scope_owner_check/);
  assert.match(migration, /builder_questions_scope_owner_check/);
});

test("migration 007 creates school/shared question categories with normalized uniqueness", () => {
  assert.match(migration, /create table if not exists k53_app\.question_categories/);
  assert.match(migration, /normalized_name text generated always as \(lower\(trim\(name\)\)\) stored/);
  assert.match(migration, /question_categories_shared_name_uq/);
  assert.match(migration, /question_categories_school_name_uq/);
  assert.match(migration, /builder_questions_category_fk/);
});

test("migration 007 rejects cross-school links and non-approved questions", () => {
  assert.match(migration, /enforce_test_question_content_scope/);
  assert.match(migration, /Only approved questions can be added to a test/);
  assert.match(migration, /Question scope does not match test owner school/);
  assert.match(migration, /Platform-shared test cannot contain school-owned questions/);
  assert.match(migration, /enforce_question_category_scope/);
  assert.match(migration, /Question category must match question content scope/);
});

test("migration 007 verification is read-only and checks new objects", () => {
  assert.match(verify, /builder_tests.*content_scope/);
  assert.match(verify, /builder_questions.*category_id/);
  assert.match(verify, /question_categories/);
  assert.match(verify, /builder_test_question_content_scope_trg/);
  assert.match(verify, /builder_question_category_scope_trg/);
  assert.doesNotMatch(verify.toLowerCase(), /\b(insert|update|delete|alter|drop|create)\s+(table|index|trigger|function|schema|policy)/);
});
