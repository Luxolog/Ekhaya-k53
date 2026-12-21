import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const assignmentMigration = "supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql";

test("test start RPCs enforce school and learner assignment before creating a session", async () => {
  const sql = await readFile(assignmentMigration, "utf8");
  const generic = sql.match(/create or replace function public\.k53_start_test_session\(p_test_template_id uuid\)([\s\S]*?)\n\$\$;/i)?.[1];
  const school = sql.match(/create or replace function public\.k53_start_school_test_session\(p_school_id uuid,p_test_template_id uuid\)([\s\S]*?)\n\$\$;/i)?.[1];
  assert.ok(generic, "generic test start RPC must exist");
  assert.ok(school, "school test start RPC must exist");
  assert.match(generic, /security definer set search_path=''/i, "generic RPC must use fixed empty search_path");
  assert.match(school, /security definer set search_path=''/i, "school RPC must use fixed empty search_path");
  assert.ok(generic.indexOf("if not exists(select 1 from public.school_test_learner_assignments") < generic.indexOf("select * into v_entitlement from public.learner_entitlements"), "assignment denial must happen before entitlement access or session creation");
  assert.match(generic, /revoke all on function public\.k53_start_test_session\(uuid\) from public,anon/i);
  assert.match(generic, /grant execute on function public\.k53_start_test_session\(uuid\) to authenticated/i);
  assert.match(school, /test_templates[\s\S]*school_id=p_school_id/i, "school RPC must bind requested school to test's owning school");
  assert.doesNotMatch(school, /update public\.test_sessions set school_id/i, "school attribution must be set by authoritative generic start, not patched after session creation");
  assert.match(school, /revoke all on function public\.k53_start_school_test_session\(uuid,uuid\) from public,anon/i);
  assert.match(school, /grant execute on function public\.k53_start_school_test_session\(uuid,uuid\) to authenticated/i);
});
