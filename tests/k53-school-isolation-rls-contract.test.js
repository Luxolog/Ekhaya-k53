import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migrationPath =
  "supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql";

test("school-only tests and content require the learner's own active school assignment", async () => {
  const sql = await readFile(migrationPath, "utf8");

  const policies = [
    ["content_versions", "content_versions_read_published_or_admin"],
    ["questions", "questions_read_published_or_admin"],
    ["test_templates", "test_templates_read_published_or_admin"],
    ["question_options", "question_options_read_published_or_admin"],
    ["question_media", "question_media_read_published_or_admin"],
  ];

  for (const [table, policy] of policies) {
    assert.match(
      sql,
      new RegExp(
        `create policy ${policy} on public\\.${table}\\s+for select to authenticated using\\s*\\(`,
        "i",
      ),
      `${table}: expected authenticated SELECT policy`,
    );
  }

  // Every learner-specific content path must be gated by assignment, active
  // school status, and active learner membership, not merely publication.
  const learnerScopedClauses = sql.split(/or exists\(select 1 from public\.school_test_learner_assignments a/);
  assert.ok(learnerScopedClauses.length >= 6, "each school-only resource needs an assignment-scoped access path");

  for (const clause of learnerScopedClauses.slice(1)) {
    const policyClause = clause.slice(0, clause.indexOf("\n);"));
    assert.match(policyClause, /a\.learner_user_id=\(select auth\.uid\(\)\)/i, "must bind assignment to signed-in learner");
    assert.match(policyClause, /schools s where s\.id=a\.school_id and s\.status='active'/i, "must require active school");
    assert.match(policyClause, /school_memberships sm where sm\.school_id=a\.school_id/i, "must verify school membership");
    assert.match(policyClause, /sm\.role='learner' and sm\.status='active'/i, "must require active learner membership");
  }

  assert.match(sql, /School-scoped practice content; school_id=%/i, "shared published content must exclude school-only content");
  assert.match(sql, /tt\.content_version_id=content_versions\.id/i, "content versions must match the assigned test");
  assert.match(sql, /tq\.question_id=questions\.id/i, "questions must belong to the assigned test");
  assert.match(sql, /tq\.question_id=question_options\.question_id/i, "options must belong to the assigned test questions");
  assert.match(sql, /tq\.question_id=question_media\.question_id/i, "media must belong to the assigned test questions");
});
