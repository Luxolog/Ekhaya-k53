import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("school dashboard exposes test builder only to school operators", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const builder = await read("src/SchoolTestBuilder.jsx");
  assert.ok(dashboard.includes("{canOperate&&<SchoolTestBuilder client={client} school={school}/>"));
  assert.ok(builder.includes("SCHOOL ASSESSMENTS"));
  assert.ok(builder.includes("Select approved school questions"));
  assert.ok(builder.includes("selected.length<1||selected.length>70"));
  assert.ok(builder.includes("k53_school_create_test_template"));
  assert.ok(builder.includes("k53_school_publish_test"));
});

test("school authoring RPCs enforce school ownership and approved question answer keys", async () => {
  const migration = await read("supabase/migrations/20261217130000_k53_school_content_authoring_rpcs.sql");
  assert.match(migration, /private\.can_manage_school\(p_school_id\)/g);
  assert.ok(migration.includes("School-scoped practice content; school_id="));
  assert.ok(migration.includes("q.school_id=p_school_id"));
  assert.ok(migration.includes("q.content_version_id=v_t.content_version_id"));
  assert.ok(migration.includes("q.category_id=v_t.category_id"));
  assert.ok(migration.includes("q.status='approved'"));
  assert.ok(migration.includes("k.question_id=q.id and k.is_correct"));
  assert.ok(migration.includes("revoke all on function public.k53_school_create_test_template"));
  assert.ok(migration.includes("grant execute on function public.k53_school_create_test_template"));
  assert.ok(migration.includes("revoke all on function public.k53_school_publish_test"));
  assert.ok(migration.includes("grant execute on function public.k53_school_publish_test"));
});

test("school test publishing is restricted to the manager's school and learner session inherits test tenant", async () => {
  const authoring = await read("supabase/migrations/20261217130000_k53_school_content_authoring_rpcs.sql");
  const assignment = await read("supabase/migrations/20261216093000_k53_school_test_assignments.sql");
  assert.ok(authoring.includes("where id=p_test_template_id and school_id=p_school_id and status='draft'"));
  assert.ok(authoring.includes("update public.test_templates set status='published' where id=p_test_template_id and school_id=p_school_id"));
  assert.ok(assignment.includes("k53_start_school_test_session"));
  assert.ok(assignment.includes("school_test_templates"));
  assert.ok(authoring.includes("new.school_id:=v_school_id"));
  assert.ok(authoring.includes("where id=new.test_template_id and status='published'"));
});

test("published school questions, tests, options and media stay inside assigned school tenants", async () => {
  const isolation = await read("supabase/migrations/20261219170000_k53_school_published_content_tenant_isolation.sql");
  assert.ok(isolation.includes("school_id is null and status='approved'"));
  assert.ok(isolation.includes("school_id is null and status='published'"));
  assert.ok(isolation.includes("private.can_manage_school(school_id)"));
  assert.ok(isolation.includes("join public.school_test_templates st on st.school_id=sm.school_id"));
  assert.ok(isolation.includes("sm.user_id=(select auth.uid()) and sm.status='active'"));
  assert.ok(isolation.includes("tq.question_id=questions.id"));
  assert.ok(isolation.includes("tq.question_id=question_options.question_id"));
  assert.ok(isolation.includes("tq.question_id=question_media.question_id"));
  assert.ok(isolation.includes("School-scoped practice content; school_id=%"));
});


test("individual learner assignment picker displays the fetched profile name", async () => {
  const builder = await read("src/SchoolTestBuilder.jsx");
  assert.ok(builder.includes("profileMap.get(m.user_id)||null"));
  assert.ok(builder.includes("m.full_name||\"Learner account\""));
  assert.ok(!builder.includes("m.profiles?.full_name"));
});


test("publishing assigns selected learners before publishing the school test", async () => {
  const builder = await read("src/SchoolTestBuilder.jsx");
  const assignment = builder.indexOf("k53_school_assign_test_to_learner");
  const publish = builder.indexOf("k53_school_publish_test");
  assert.ok(assignment >= 0 && publish > assignment, "learner assignments must be written before publish RPC");
  assert.ok(builder.includes("Assign all selected learners before publishing"));
});
