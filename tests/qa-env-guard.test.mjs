import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";

const guard = new URL("../scripts/verify-qa-env.mjs", import.meta.url).pathname;
const run = (env) => spawnSync(process.execPath, [guard], {
  env: { ...process.env, ...env },
  encoding: "utf8",
});

test("QA guard refuses missing environment", () => {
  const result = run({ VITE_SUPABASE_URL: "", VITE_SUPABASE_PUBLISHABLE_KEY: "" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /QA ENV BLOCKED/);
});

test("QA guard refuses known pilot/live project ref", () => {
  const result = run({
    VITE_SUPABASE_URL: "https://uokpkonbobxsmhfkdxug.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "qa-public-placeholder",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /known pilot\/live Supabase project/);
});

test("QA guard refuses non-HTTPS endpoints", () => {
  const result = run({
    VITE_SUPABASE_URL: "http://qa-example.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "qa-public-placeholder",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /HTTPS/);
});

test("QA guard refuses privileged key formats", () => {
  const result = run({
    VITE_SUPABASE_URL: "https://qa-example.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "service_role-secret",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /privileged\/secret key/);
});

test("QA guard refuses URL with embedded credentials or query", () => {\n  const result = run({\n    VITE_SUPABASE_URL: "https://qa-user:password@isolated-qa-example.supabase.co?debug=1",\n    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_placeholder",\n  });\n  assert.notEqual(result.status, 0);\n  assert.match(result.stderr, /clean project origin/);\n});\n\ntest("QA guard refuses placeholder publishable key", () => {\n  const result = run({\n    VITE_SUPABASE_URL: "https://isolated-qa-example.supabase.co",\n    VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder-key",\n  });\n  assert.notEqual(result.status, 0);\n  assert.match(result.stderr, /placeholder/);\n});\n\ntest("QA guard accepts isolated HTTPS hosted Supabase config", () => {
  const result = run({
    VITE_SUPABASE_URL: "https://isolated-qa-example.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_placeholder",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /QA environment identity checks passed/);
});
