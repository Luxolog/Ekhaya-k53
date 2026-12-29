#!/usr/bin/env node
/**
 * Fail-closed guard for hosted K53 QA runs.
 * This validates target identity only; it does not apply migrations or deploy.
 */
const liveProjectRef = "uokpkonbobxsmhfkdxug";
const url = process.env.VITE_SUPABASE_URL ?? "";
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

function fail(message) {
  console.error(`QA ENV BLOCKED: ${message}`);
  process.exit(1);
}

if (!url || !key) {
  fail("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from a dedicated QA Supabase project.");
}
let parsed;
try {
  parsed = new URL(url);
} catch {
  fail("VITE_SUPABASE_URL must be a valid HTTPS URL.");
}
if (parsed.protocol !== "https:") fail("Supabase URL must use HTTPS.");
const ref = parsed.hostname.split(".")[0];
if (!ref || ref === liveProjectRef || url.includes(liveProjectRef)) {
  fail("Configured URL points to the known pilot/live Supabase project. Refusing QA.");
}
if (!parsed.hostname.endsWith(".supabase.co")) {
  fail("Expected a hosted Supabase project URL ending in .supabase.co; verify the QA target manually.");
}
if (/service_role|secret|sb_secret/i.test(key)) {
  fail("A privileged/secret key was supplied. Use the QA publishable key only in the browser.");
}
console.log("QA environment identity checks passed.");
console.log(`Target project ref: ${ref}`);
console.log("This is a configuration guard only—not hosted workflow acceptance.");
