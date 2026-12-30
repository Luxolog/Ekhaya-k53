import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../scripts/render-migrations/008_immutable_test_release_snapshots.sql", import.meta.url), "utf8");
const verify = await readFile(new URL("../scripts/render-migrations/008_immutable_test_release_snapshots_verify.sql", import.meta.url), "utf8");

test("008 creates versioned published releases with question cap and pass mark", () => {
  assert.match(migration, /builder_test_releases/);
  assert.match(migration, /unique \(test_id, release_number\)/);
  assert.match(migration, /question_count between 1 and 70/);
  assert.match(migration, /pass_mark_percent between 0 and 100/);
  assert.match(migration, /builder_test_one_current_release_uq/);
});

test("008 snapshots prompts, media references and ordered answer options", () => {
  assert.match(migration, /builder_test_release_questions/);
  assert.match(migration, /prompt_snapshot/);
  assert.match(migration, /image_object_key_snapshot/);
  assert.match(migration, /builder_test_release_options/);
  assert.match(migration, /option_text_snapshot/);
  assert.match(migration, /is_correct boolean not null/);
});

test("008 makes snapshot content immutable and permits only release retirement", () => {
  assert.match(migration, /prevent_release_snapshot_mutation/);
  assert.match(migration, /Published test release snapshot content is immutable/);
  assert.match(migration, /prevent_release_header_mutation/);
  assert.match(migration, /only retirement is permitted/);
  assert.match(migration, /builder_test_release_header_lock_trg/);
});

test("008 verification checks release tables and immutability triggers without writes", () => {
  assert.match(verify, /builder_test_releases/);
  assert.match(verify, /builder_test_release_questions/);
  assert.match(verify, /builder_test_release_options/);
  assert.match(verify, /builder_release_question_snapshot_lock_trg/);
  assert.match(verify, /builder_release_option_snapshot_lock_trg/);
  assert.match(verify, /builder_test_release_header_lock_trg/);
  assert.doesNotMatch(verify.toLowerCase(), /\b(insert|update|delete|alter|drop|create)\s+(table|index|trigger|function|schema|policy)/);
});
