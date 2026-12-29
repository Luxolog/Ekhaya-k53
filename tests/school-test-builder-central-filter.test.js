import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const builderPath = new URL('../src/SchoolTestBuilder.jsx', import.meta.url);

test('central published tests select school_id before filtering platform-owned tests', async () => {
  const source = await readFile(builderPath, 'utf8');
  assert.match(source, /test_templates\(id,code,title,status,duration_minutes,pass_mark_percent,school_id\)/);
  assert.match(source, /x\.school_id\s*==\s*null\s*&&\s*x\.status\s*===\s*'published'/);
});
