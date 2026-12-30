import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const editor = readFileSync(new URL('../src/ContentManager.jsx', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../supabase/migrations/20261230100000_k53_allow_editing_approved_questions.sql', import.meta.url), 'utf8');

test('approved questions expose the Edit action in the Question Bank', () => {
  assert.match(editor, /\['draft','review','rejected','approved'\]\.includes\(q\.status\).*Edit/);
});

test('editing an approved question returns it to draft for a fresh review', () => {
  assert.match(migration, /status in \('draft','review','rejected','approved'\)/);
  assert.match(migration, /status='draft'/);
});

test('approved question edits continue to support 2–6 options and one correct answer', () => {
  assert.match(migration, /v_option_count<2 or v_option_count>6/);
  assert.match(migration, /v_correct_count<>1/);
  assert.match(migration, /on conflict\(question_id,option_key\) do update/);
});
