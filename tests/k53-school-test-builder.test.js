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
  assert.ok(builder.includes("k53_school_publish_and_assign_test"));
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


test("publishing uses one atomic server operation for test publication and learner assignment", async () => {
  const builder = await read("src/SchoolTestBuilder.jsx");
  const migration = await read("supabase/migrations/20261231172000_k53_atomic_school_test_publish_assignment.sql");
  assert.ok(builder.includes("k53_school_publish_and_assign_test"));
  assert.ok(migration.includes("perform public.k53_school_publish_test"));
  assert.ok(migration.includes("public.school_test_templates"));
  assert.ok(migration.includes("public.k53_school_assign_test_to_learner"));
  assert.ok(migration.includes("Duplicate learner selections are not allowed"));
  assert.ok(migration.includes("Active school manager access required"));
});


test("each school can configure its own palette, logo, favicon and feedback preference", async () => {
  const branding = await read("src/SchoolBranding.jsx");
  assert.ok(branding.includes("primary_color"));
  assert.ok(branding.includes("secondary_color"));
  assert.ok(branding.includes("accent_color"));
  assert.ok(branding.includes("logo_url"));
  assert.ok(branding.includes("favicon_url"));
  assert.ok(branding.includes("answer_feedback_mode"));
  assert.ok(branding.includes("value=\"immediate\""));
  assert.ok(branding.includes("value=\"end\""));
  assert.ok(branding.includes("schools').update({branding:{...branding,school_name:school.name}"));
  assert.ok(branding.includes("uploadLogo(e.target.files?.[0],'favicon')"));
});

test("school favicon URL is applied to the browser tab when domain branding loads", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("schoolBranding?.favicon_url"));
  assert.ok(app.includes("document.querySelector('link[rel~=\"icon\"]')"));
  assert.ok(app.includes("link.href=favicon"));
});


test("immediate answer feedback is shown only for schools configured for it and clears on question navigation", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("branding?.answer_feedback_mode==='immediate'"));
  assert.ok(learner.includes("k53_get_immediate_answer_feedback"));
  assert.ok(learner.includes("answerFeedback.is_correct?'success':'error'"));
  assert.ok(learner.includes("answerFeedback.selected_option||'Not available'"));
  assert.ok(learner.includes("answerFeedback.correct_option||'Not available'"));
  assert.ok(learner.includes("answerFeedback.explanation"));
  assert.ok(learner.includes("setAnswerFeedback(null);setCurrentQuestionIndex"));
  assert.ok(!learner.includes("answerFeedback.correct_option_text"));
});

test("immediate feedback RPC requires authenticated owner, active unexpired session, school immediate mode and test question", async () => {
  const migration = await read("supabase/migrations/20261221140000_k53_school_immediate_answer_feedback.sql");
  assert.ok(migration.includes("auth.uid() is null"));
  assert.ok(migration.includes("learner_user_id=auth.uid()"));
  assert.ok(migration.includes("v_session.status<>'in_progress'"));
  assert.ok(migration.includes("v_session.expires_at<=now()"));
  assert.ok(migration.includes("answer_feedback_mode"));
  assert.ok(migration.includes("not found then raise exception 'Save an answer"));
  assert.ok(migration.includes("tq.test_template_id=v_session.test_template_id"));
  assert.ok(migration.includes("q.status='approved'"));
  assert.ok(migration.includes("q.content_version_id=v_session.content_version_id"));
  assert.ok(migration.includes("private.question_answer_keys"));
  assert.ok(migration.includes("revoke all on function public.k53_get_immediate_answer_feedback"));
  assert.ok(migration.includes("to authenticated"));
});

test("school test builder previews ordered questions and signed question/option images before publishing", async () => {
 const builder=await read("src/SchoolTestBuilder.jsx");
 assert.ok(builder.includes("async function previewTest(id)"));
 assert.ok(builder.includes("PRE-PUBLISH REVIEW"));
 assert.ok(builder.includes("createSignedUrl(item.storage_path,3600)"));
 assert.ok(builder.includes("setPreviewMedia(Object.fromEntries(signed))"));
 assert.ok(builder.includes("previewMedia[m.id]"));
 assert.ok(builder.includes("question_options(id,option_key,option_text)"));
 assert.ok(builder.includes("Close preview"));
});
