import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("school operator can select an existing published test and an active learner for individual assignment", async () => {
  const builder = await read("src/SchoolTestBuilder.jsx");
  assert.ok(builder.includes('aria-label="Assign published test to learner"'));
  assert.ok(builder.includes('tests.filter(t=>t.status==="published")'));
  assert.ok(builder.includes("learners.map(m=><option"));
  assert.ok(builder.includes("k53_school_assign_test_to_learner"));
  assert.ok(builder.includes("setNotice('Published test assigned to the selected learner.')"));
});

test("school learner library loads IDs from learner-specific assignments, not school-wide test links", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("from('school_test_learner_assignments').select('test_template_id')"));
  assert.ok(learner.includes(".eq('learner_user_id',user.id)"));
  assert.ok(learner.includes(".in('id',assignedIds)"));
  assert.ok(!learner.includes("from('school_test_templates').select('test_template_id').eq('school_id',branding.school_id)"));
});

test("assignment RPC and RLS bind published tests to same active school learner", async () => {
  const migration = await read("supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql");
  const assignmentRpc = await read("supabase/migrations/20261223190000_k53_central_test_school_assignment_and_policy_fix.sql");
  assert.ok(migration.includes("learner_user_id=(select auth.uid())"));
  assert.ok(migration.includes("sm.role='learner' and sm.status='active'"));
  assert.ok(migration.includes("as restrictive for select to authenticated using"));
  assert.ok(migration.includes("a.test_template_id=test_templates.id and a.learner_user_id=(select auth.uid())"));
  assert.ok(migration.includes("s.status='active'"));
  assert.ok(migration.includes("sm.role='learner' and sm.status='active'"));
  assert.ok(assignmentRpc.includes("private.can_manage_school(p_school_id)"));
  assert.ok(assignmentRpc.includes("Choose an active learner from this school"));
  assert.ok(assignmentRpc.includes("tt.school_id is null and exists(select 1 from public.school_test_templates"));
});

test("generic learner session start rejects unassigned school test and checks school membership lifecycle", async () => {
  const migration = await read("supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql");
  assert.ok(migration.includes("This practice test has not been assigned to you"));
  assert.ok(migration.includes("This driving school workspace is not active"));
  assert.ok(migration.includes("active learner membership for this driving school"));
});
