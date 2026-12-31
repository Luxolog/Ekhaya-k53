import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("school Edge Functions enforce the shared origin allowlist", async () => {
  for (const name of ["k53-school-invitations","k53-verify-school-domain","k53-verify-school-email-domain","k53-school-send-test-email"]) {
    const source = await read(`supabase/functions/${name}/index.ts`);
    assert.ok(source.includes("../_shared/cors.ts"), name);
    assert.ok(source.includes("rejectDisallowedOrigin(req)"), name);
    assert.ok(source.includes("corsHeadersFor(req)"), name);
    assert.ok(!source.includes('Access-Control-Allow-Origin":"*"'), name);
    assert.ok(source.includes("Authorization"), name);
  }
});

test("shared CORS helper requires exact configured origins", async () => {
  const source = await read("supabase/functions/_shared/cors.ts");
  assert.ok(source.includes("K53_ALLOWED_ORIGINS"));
  assert.ok(source.includes("allowedOrigins().includes(normalized)"));
  assert.ok(source.includes("localhost"));
  assert.ok(source.includes('"Vary": "Origin"'));
});

test("invitation storage keeps only token hashes and enforces single pending invitation", async () => {
  const migration = await read("supabase/migrations/20261216150000_k53_school_invitations.sql");
  const edge = await read("supabase/functions/k53-school-invitations/index.ts");
  assert.ok(migration.includes("token_hash text not null unique"));
  assert.ok(migration.includes("where status='pending'"));
  assert.ok(edge.includes('crypto.subtle.digest("SHA-256"'));
  assert.ok(edge.includes('.lte("expires_at",new Date().toISOString())'));
  assert.ok(edge.includes('error?.code==="23505"'));
});

test("invitation acceptance is transactional, verified-email gated and service-role only", async () => {
  const migration = await read("supabase/migrations/20261216153000_k53_atomic_invitation_acceptance.sql");
  assert.match(migration, /security definer/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /email_confirmed_at is not null/i);
  assert.match(migration, /grant execute .* to service_role/i);
  assert.match(migration, /revoke all .* from public, anon, authenticated/i);
  assert.match(migration, /insert into public\.school_memberships/i);
  assert.match(migration, /set status='accepted'/i);
});

test("school invitation UI and auth callback preserve invitation acceptance flow", async () => {
  const app = await read("src/main.jsx");
  const ui = await read("src/SchoolInvitations.jsx");
  assert.ok(app.includes("new URLSearchParams(window.location.search).get('invite')"));
  assert.ok(app.includes("emailRedirectTo: window.location.origin + window.location.search"));
  assert.ok(app.includes("k53-school-invitations"));
  assert.ok(ui.includes("function revoke"));
  assert.ok(ui.includes("navigator.clipboard.writeText"));
});

test("instructor data visibility is restricted to assigned learners", async () => {
  const migration = await read("supabase/migrations/20261216110000_k53_instructor_learner_assignments.sql");
  const workspace = await read("src/InstructorWorkspace.jsx");
  assert.ok(migration.includes("school_instructor_learners"));
  assert.ok(migration.includes("instructor_user_id"));
  assert.ok(migration.includes("learner_user_id"));
  assert.ok(workspace.includes("school_instructor_learners"));
  assert.ok(workspace.includes("learner_user_id"));
});

test("invited school learners enter the school-scoped learner portal, not the owner dashboard", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("schoolAccess?.my_role==='learner'"));
  assert.ok(app.includes("school_id:schoolAccess.id"));
  assert.ok(app.includes("<LearnerPortal client={supabase} user={session.user}"));
});

test("school owners with multiple workspaces can switch between them", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("schoolChoices.length>1"));
  assert.ok(app.includes('aria-label="Switch driving school"'));
  assert.ok(app.includes(".order('created_at',{ascending:true})"));
  assert.ok(!app.includes(".limit(1).maybeSingle()"));
});


test("historical pre-range template migration documents the original 70-question baseline", async () => {
  const migration = await read("supabase/migrations/20261216184000_k53_variable_question_option_counts.sql");
  assert.ok(migration.includes("p_question_ids is null or cardinality(p_question_ids)<>70"));
  assert.ok(migration.includes("count(*) from public.question_options o where o.question_id=q.id) between 2 and 6"));
  assert.ok(migration.includes("A,B,C,D,E,F"));
  assert.ok(migration.includes("q.category_id=v_template.category_id"));
  assert.ok(migration.includes("q.content_version_id=v_template.content_version_id"));
  assert.ok(migration.includes("for update"));
  assert.ok(migration.includes("v_template.status not in ('draft','review')"));
  assert.ok(migration.includes("nullif(trim(v_template.code),'') is null"));
  assert.ok(migration.includes("count(*) from private.question_answer_keys ak where ak.question_id=q.id and ak.is_correct)=1"));
});


test("school dashboards explicitly scope learner results to the selected school", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const instructor = await read("src/InstructorWorkspace.jsx");
  assert.ok(dashboard.includes("test_sessions!inner(school_id)"));
  assert.ok(dashboard.includes(".eq('test_sessions.school_id',school.id)"));
  assert.ok(instructor.includes("test_sessions!inner(school_id)"));
  assert.ok(instructor.includes(".eq('test_sessions.school_id',school.id)"));
});

test("school invitation acceptance cannot grant access before email verification", async () => {
  const edge = await read("supabase/functions/k53-school-invitations/index.ts");
  const rpc = await read("supabase/migrations/20261216153000_k53_atomic_invitation_acceptance.sql");
  assert.ok(edge.includes("if(!actor.email_confirmed_at)"));
  assert.ok(rpc.includes("email_confirmed_at is not null"));
  assert.ok(rpc.includes("for update"));
  assert.ok(rpc.includes("v_school_status is distinct from 'active'"));
});

test("instructor workspace fetches only assignments for the signed-in instructor and selected school", async () => {
  const workspace = await read("src/InstructorWorkspace.jsx");
  assert.ok(workspace.includes(".eq('school_id',school.id)"));
  assert.ok(workspace.includes(".eq('instructor_user_id',user.id)"));
  assert.ok(workspace.includes("const ids=rows.map(x=>x.learner_user_id)"));
  assert.ok(workspace.includes(".eq('test_sessions.school_id',school.id)"));
});


test("invitation revocation reports concurrent acceptance instead of false success", async () => {
  const edge = await read("supabase/functions/k53-school-invitations/index.ts");
  assert.ok(edge.includes('.eq("id",id).eq("status","pending").select("id").maybeSingle()'));
  assert.ok(edge.includes("if(!revoked)return reply(req,{error:\"Invitation is no longer pending and could not be revoked.\",},409)") || edge.includes("if(!revoked)return reply(req,{error:\"Invitation is no longer pending and could not be revoked.\"},409)"));
});

test("service-role invitation acceptance RPC pins an empty search path", async () => {
  const migration = await read("supabase/migrations/20261216170000_k53_invitation_rpc_search_path.sql");
  assert.match(migration, /alter function public\.k53_accept_school_invitation\(text,uuid,text\) set search_path = ''/i);
});


test("school email sender trigger uses valid dollar quoting and schema-qualified pgcrypto", async () => {
  const migration = await read("supabase/migrations/20261216130000_k53_school_email_identity.sql");
  const nl = String.fromCharCode(10);
  assert.ok(migration.includes("as $$" + nl + "begin"));
  assert.ok(migration.includes("extensions.gen_random_bytes(18)"));
  assert.ok(migration.includes(nl + "$$;" + nl + nl + "drop trigger"));
  assert.ok(!migration.includes("as $" + nl + "begin"));
});


test("PDF import Edge Function bundles the exact-origin CORS allowlist for deployment", async () => {
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  assert.ok(edge.includes("K53_ALLOWED_ORIGINS"));
  assert.ok(edge.includes("rejectDisallowedOrigin(req)"));
  assert.ok(edge.includes("corsHeadersFor(req)"));
  assert.ok(edge.includes("allowedOrigins().includes(normalized)"));
  assert.ok(!edge.includes('Access-Control-Allow-Origin": "*"'));
});

test("school test-email Edge Function parses JSON and provider responses correctly", async () => {
  const edge = await read("supabase/functions/k53-school-send-test-email/index.ts");
  assert.ok(edge.includes("body=await req.json()"));
  assert.ok(edge.includes("await domainsResponse.json()"));
  assert.ok(edge.includes("await sendResponse.json().catch"));
  assert.ok(!edge.includes("req.json(), )"));
});


test("PDF imports use unique batch-scoped codes and preserve source page provenance", async () => {
  const ui = await read("src/TestPaperImport.jsx");
  assert.ok(ui.includes("setImportBatchCode('IMP-' + crypto.randomUUID()"));
  assert.ok(ui.includes("p_question_code: code"));
  assert.ok(ui.includes("p_source_reference: sourceReference"));
  assert.ok(ui.includes("answer-key confidence: ' + (q.answer_key_confidence || 'not supplied')"));
  assert.ok(ui.includes("review flags: ' + (q.review_flags || []).join(' | ')"));
  assert.ok(ui.includes("p_correct_option_key: null"), "document import must leave extracted answer keys unverified until admin review");
});

test("imported question drafts permit an unverified answer key but never auto-approve", async () => {
  const migration = await read("supabase/migrations/20261216184000_k53_variable_question_option_counts.sql");
  assert.ok(migration.includes("p_correct_option_key text"));
  assert.ok(migration.includes("'draft',auth.uid()"));
  assert.ok(migration.includes("if v_correct_key is not null then"));
  assert.ok(migration.includes("private.question_answer_keys"));
  assert.ok(migration.includes("revoke all on function public.k53_admin_create_imported_question_draft"));
});


test("AI draft Edge Function is version-controlled and uses the shared CORS allowlist", async () => {
  const edge = await read("supabase/functions/k53-ai-draft-question/index.ts");
    assert.ok(edge.includes("const allowedOrigins = () =>"));
    assert.ok(edge.includes("rejectDisallowedOrigin(req)"));
    assert.ok(edge.includes("corsHeadersFor(req)"));
  assert.ok(edge.includes("rejectDisallowedOrigin(req)"));
  assert.ok(edge.includes("corsHeadersFor(req)"));
  assert.ok(!edge.includes('Access-Control-Allow-Origin": "*"'));
});


test("signed-in users without school membership can register a pending school workspace", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("function SchoolRegistration"));
  assert.ok(app.includes("owner_user_id:user.id,status:'pending'"));
  assert.ok(app.includes("if(!admin)return <><SchoolRegistration"));
  assert.ok(app.includes("awaiting Ekhaya activation"));
});

test("school owners can access branding and contact settings from their workspace", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const branding = await read("src/SchoolBranding.jsx");
  assert.ok(dashboard.includes("Branding & school settings"));
  assert.ok(dashboard.includes("<SchoolBranding"));
  assert.ok(branding.includes("contact_email:contactEmail.trim()||null"));
  assert.ok(branding.includes("contact_phone:contactPhone.trim()||null"));
  assert.ok(branding.includes("Back to school dashboard"));
});


test("school activation is platform-admin RPC only and owners cannot self-promote", async () => {
  const migration = await read("supabase/migrations/20261216181000_k53_school_membership_role_hardening.sql");
  const app = await read("src/main.jsx");
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(migration.includes("revoke update on public.schools from authenticated"));
  assert.ok(migration.includes("grant update (name,slug,branding,contact_email,contact_phone,updated_at) on public.schools to authenticated"));
  assert.ok(migration.includes("k53_admin_set_school_status"));
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("user_id <> (select auth.uid())"));
  assert.ok(migration.includes("role in ('school_admin','instructor','learner')"));
  assert.ok(app.includes("client.rpc('k53_admin_set_school_status'"));
  assert.ok(dashboard.includes("client.from('school_memberships').update({[field]:value})"));
});


test("question editing can add a missing answer key for imported draft questions", async () => {
  const migration = await read("supabase/migrations/20261216182000_k53_admin_update_question_answer_key_upsert.sql");
  assert.ok(migration.includes("on conflict (question_id,option_id) do update"));
  assert.ok(migration.includes("private.question_answer_keys"));
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("status='draft'"));
});


test("instructors can read assessment sessions and answers only for explicitly assigned learners", async () => {
  const migration = await read("supabase/migrations/20261216183000_k53_instructor_assessment_scope_hardening.sql");
  assert.ok(migration.includes("drop policy if exists sessions_select_learner_school_or_admin"));
  assert.ok(migration.includes("drop policy if exists answers_select_learner_school_or_admin"));
  assert.ok(migration.includes("public.school_instructor_learners il"));
  assert.ok(migration.includes("il.instructor_user_id = (select auth.uid())"));
  assert.ok(migration.includes("il.learner_user_id = test_sessions.learner_user_id"));
  assert.ok(migration.includes("il.learner_user_id = s.learner_user_id"));
  assert.ok(migration.includes("private.can_manage_school(school_id)"));
  assert.ok(migration.includes("private.is_platform_admin()"));
});


test("CSV question imports allow missing answer keys and preserve source provenance as drafts", async () => {
  const manager = await read("src/ContentManager.jsx");
  const importFn = manager.slice(manager.indexOf("async function importQuestions"), manager.indexOf("async function downloadFailedRows"));
  assert.ok(manager.includes("const required=['question_code','prompt','option_a','option_b']"));
  assert.ok(manager.includes("if(key&&!['A','B','C','D','E','F'].includes(key))"));
  assert.ok(manager.includes("_needsAnswerReview:!key"));
  assert.ok(importFn.includes("k53_admin_create_imported_question_draft"));
  assert.ok(importFn.includes("p_correct_option_key:r._correct_option_key"));
  assert.ok(importFn.includes("p_source_reference:sourceReference"));
  assert.ok(importFn.includes("p_explanation:r.explanation?.trim()||null"));
  assert.ok(manager.includes("_needsAnswerReview:!key"));
});


test("content manager renders a single CSV import history panel with failure exports", async () => {
  const manager = await read("src/ContentManager.jsx");
  assert.equal(manager.split("<h2>Recent CSV imports</h2>").length - 1, 1);
  assert.ok(manager.includes("downloadHistoryFailures(batch)"));
  assert.ok(manager.includes("Failure report"));
});


test("PDF extraction never infers correct answers from red markings or any other source marks", async () => {
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  assert.ok(edge.includes("Do NOT identify, solve, infer, transcribe, or return correct answers"));
  assert.ok(edge.includes("even if the source uses red highlighting or other answer marks"));
  assert.ok(edge.includes("The correct_option field must always be null"));
  assert.ok(edge.includes("const key = null"));
  assert.ok(edge.includes("Answer key intentionally omitted"));
  assert.ok(edge.includes('ready_to_save: Boolean(String(q.prompt || "").trim()) && options.length >= 2 && options.length <= 6 && keys.join(",") === expectedKeys.join(",")'));
  assert.ok(edge.includes("Do not claim content is official or legally verified"));
});



test("editing an existing question retains editable wording and opens its image manager", async () => {
  const manager = await read("src/ContentManager.jsx");
  const edit = manager.slice(manager.indexOf("async function saveEditedQuestion"), manager.indexOf("async function reviewSelectedQuestions"));
  assert.ok(edit.includes("p_prompt:prompt.trim()"));
  assert.ok(edit.includes("p_question_code:questionCode.trim()"));
  assert.ok(manager.includes("setHasImage((q.question_media||[]).length>0)"));
  assert.ok(manager.includes("onClick={()=>openMedia(editingQuestion)}"));
});

test("question illustrations can be attached to individual answer options", async () => {
  const migration = await read("supabase/migrations/20261216185000_k53_option_level_question_media.sql");
  const admin = await read("src/ContentManager.jsx");
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(migration.includes("question_media_question_option_fkey"));
  assert.ok(admin.includes("option_id:mediaOptionId||null"));
  assert.ok(admin.includes("Attach image to<select"));
  assert.ok(learner.includes("option-illustrations"));
  assert.ok(learner.includes("question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)"));
  assert.ok(learner.includes("optionMediaResult"));
  assert.ok(learner.includes(".in('option_id',optionIds)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
});

test("learner assessments show one question at a time with image media and explicit next navigation", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("currentQuestionIndex"));
  assert.ok(learner.includes("Question {currentQuestionIndex+1} of"));
  assert.ok(learner.includes("question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)"));
  assert.ok(learner.includes("createSignedUrl(item.storage_path,3600)"));
  assert.ok(learner.includes("className=\"question-illustrations\""));
  assert.ok(learner.includes(">Next question"));
  assert.ok(learner.includes("Finish and submit"));
});

test("question authoring provides image yes/no and a single correct-answer checkbox", async () => {
  const manager = await read("src/ContentManager.jsx");
  assert.ok(manager.includes("This question has an image"));
  assert.ok(manager.includes("checked={hasImage}"));
  assert.ok(manager.includes('type="checkbox" checked={o.is_correct}'));
  assert.ok(manager.includes("if(inlineImage){"));\n  assert.ok(manager.includes("await saveInlineQuestionImage(createdQuestionId)"));
  assert.ok(manager.includes("const blankOptions=()=>[{option_key:'A'"));
});

test("practice tests allow 1–70 questions and reject counts outside that range", async () => {
  const manager = await read("src/TestTemplateManager.jsx");
  const migration = await read("supabase/migrations/20261216190000_k53_test_template_question_count_range.sql");
  assert.ok(manager.includes("selected.length<1||selected.length>70"));
  assert.ok(manager.includes("Select 1–70 approved questions"));
  assert.ok(migration.includes("cardinality(p_question_ids)<1 or cardinality(p_question_ids)>70"));
  assert.ok(migration.includes("v_total<1 or v_total>70"));
  assert.ok(migration.includes("one verified answer key"));
  assert.ok(migration.includes("between 2 and 6"));
});

test("question bank uses offset-based server pagination and appends subsequent pages", async () => {
  const manager = await read("src/ContentManager.jsx");
  assert.ok(manager.includes("k53_admin_get_question_bank_page"));
  assert.ok(manager.includes("p_offset:start,p_page_size:10"));
  assert.ok(manager.includes("setHasMoreQuestions((base||[]).length===10)"));
  assert.ok(manager.includes("setQuestions(old=>[...old,...(base||[]).map(x=>({...x,question_options:x.question_options||[],question_media:x.question_media||[]}))])"));
  assert.ok(manager.includes("Load more questions"));
});

test("question bank pagination delegates consistent ordering to its admin RPC", async () => {
  const manager = await read("src/ContentManager.jsx");
  const migration = await read("supabase/migrations/20261228100000_k53_admin_question_bank_paged_rpc.sql");
  assert.ok(manager.includes("k53_admin_get_question_bank_page"));
  assert.ok(migration.includes("order by q.created_at desc, q.id desc"));
  assert.ok(migration.includes("p_offset"));
  assert.ok(migration.includes("p_page_size"));
});

test("K53 content authoring and import support three-option questions and variable option counts", async () => {
  const manager = await read("src/ContentManager.jsx");
  const pdfUi = await read("src/TestPaperImport.jsx");
  const edge = await read("supabase/functions/k53-ai-import-test/index.ts");
  const migration = await read("supabase/migrations/20261216184000_k53_variable_question_option_counts.sql");
  assert.ok(manager.includes("const blankOptions=()=>[{option_key:'A'"));
  assert.ok(manager.includes("function addOption()"));
  assert.ok(manager.includes("function removeOption(i)"));
  assert.ok(manager.includes("rows.length<2||rows.length>6"));
  assert.ok(pdfUi.includes("q.options.length < 2 || q.options.length > 6"));
  assert.ok(edge.includes('enum: ["A","B","C","D","E","F"]'));
  assert.ok(edge.includes("options.length < 2 || options.length > 6"));
  assert.ok(migration.includes("v_option_count<2 or v_option_count>6"));
  assert.ok(migration.includes("A,B,C"));
  assert.ok(migration.includes("Exactly one option must be marked as correct"));
  assert.ok(migration.includes("question_options"));
});


test("school invitations can send through Resend while retaining a manual-link fallback", async () => {
  const edge = await read("supabase/functions/k53-school-invitations/index.ts");
  assert.ok(edge.includes('Deno.env.get("RESEND_API_KEY")'));
  assert.ok(edge.includes('Deno.env.get("K53_PLATFORM_FROM_EMAIL")'));
  assert.ok(edge.includes("support@ekhayatech.co.za"));
  assert.ok(edge.includes('fetch("https://api.resend.com/emails"'));
  assert.ok(edge.includes('delivery="email_sent"'));
  assert.ok(edge.includes('let delivery="link_only"'));
  assert.ok(edge.includes("invite_url:inviteUrl"));
  assert.ok(edge.includes("share the secure invitation link manually"));
});


test("school invitation UI displays backend email delivery status and manual fallback", async () => {
  const ui = await read("src/SchoolInvitations.jsx");
  assert.ok(ui.includes("setMessage(data.message||'Invitation created.')"));
  assert.ok(ui.includes("If Resend email delivery is configured"));
  assert.ok(ui.includes("<b>Secure invitation link</b>"));
  assert.ok(ui.includes("finally{setBusy(false)}"));
  assert.ok(ui.includes("Could not load school invitations."));
  assert.ok(ui.includes("Invitation could not be revoked. Please refresh and try again."));
});


test("learner player never substitutes a client-estimated expiry for the server session expiry", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("if(sessionError||!session?.expires_at)"));
  assert.ok(learner.includes("expires_at:session.expires_at"));
  assert.ok(!learner.includes("fallbackExpiresAt"));
  assert.ok(!learner.includes("Date.now()+Math.max(1,Number(test.duration_minutes)"));
});

test("learner result is retained for safe review retry when review retrieval fails", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("error:reviewError"));
  assert.ok(learner.includes("if(reviewError||!Array.isArray(reviewData))"));
  assert.ok(learner.includes("Select Finish and submit again"));
  assert.ok(learner.includes("setSessionId(null);setActiveTest(null);refresh()"));
});


test("K53 submission requires a complete unique question set and exactly one answer key", async () => {
  const migration = await read("supabase/migrations/20261216202000_k53_submission_integrity_hardening.sql");
  assert.ok(migration.includes("p_answers is null or jsonb_typeof(p_answers) <> 'array'"));
  assert.ok(migration.includes("count(distinct (item->>'question_id')::uuid)"));
  assert.ok(migration.includes("Submitted answers must match every question in this test exactly once"));
  assert.ok(migration.includes(") <> 1"));
  assert.ok(migration.includes("Every answer must contain valid question and option identifiers"));
  assert.ok(migration.includes("k53_submit_test"));
  assert.ok(!migration.includes("p_score"));
  assert.ok(!migration.includes("p_correct"));
});


test("learner answer drafts are private, ownership-scoped, validated and resumable", async () => {
  const migration = await read("supabase/migrations/20261216213000_k53_durable_answer_drafts_and_session_recovery.sql");
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(migration.includes("create table if not exists public.test_session_answer_drafts"));
  assert.ok(migration.includes("revoke all on public.test_session_answer_drafts from anon, authenticated"));
  assert.ok(migration.includes("learner_user_id=auth.uid()"));
  assert.ok(migration.includes("v_session.expires_at <= now()"));
  assert.ok(migration.includes("Selected answer does not belong to this test question"));
  assert.ok(migration.includes("k53_get_test_answer_drafts"));
  assert.ok(learner.includes("k53_save_test_answer_draft"));
  assert.ok(learner.includes("k53_get_test_answer_drafts"));
  assert.ok(learner.includes("Recover the learner's own unexpired attempt"));
  assert.ok(learner.includes("openSession.school_id===branding.school_id"));
  assert.ok(learner.includes("openSession.school_id===null"));
});

test("learner start actions reuse an active session within the correct school scope", async () => {
  const migration = await read("supabase/migrations/20261216213000_k53_durable_answer_drafts_and_session_recovery.sql");
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(migration.includes("k53_start_or_resume_test_session"));
  assert.ok(migration.includes("k53_start_or_resume_school_test_session"));
  assert.ok(migration.includes("school_id is null and status='in_progress'"));
  assert.ok(migration.includes("school_id=p_school_id and status='in_progress'"));
  assert.ok(learner.includes("k53_start_or_resume_test_session"));
  assert.ok(learner.includes("k53_start_or_resume_school_test_session"));
});


test("K53 submission must match saved drafts and persist expiry without exception rollback", async () => {
  const migration = await read("supabase/migrations/20261216220000_k53_submission_uses_saved_drafts_and_persists_expiry.sql");
  assert.ok(migration.includes("test_session_answer_drafts"));
  assert.ok(migration.includes("Submitted answers must match the saved answer drafts exactly"));
  assert.ok(migration.includes("return jsonb_build_object('session_id',p_session_id,'expired',true)"));
  assert.ok(!migration.includes("update public.test_sessions set status='expired' where id=p_session_id;\
    raise exception"));
});

test("learner cannot submit while an answer save is pending and resumes with saved drafts", async () => {
  const learner = await read("src/LearnerPortal.jsx");
  assert.ok(learner.includes("const [savingAnswer,setSavingAnswer]=useState(false)"));
  assert.ok(learner.includes("disabled={remaining<=0||savingAnswer}"));
  assert.ok(learner.includes("disabled={submitting||savingAnswer||remaining<=0||answered!==orderedQuestions.length}"));
  assert.ok(learner.includes("const {data:drafts,error:draftError}=await client.rpc('k53_get_test_answer_drafts',{p_session_id:data})"));
  assert.ok(learner.includes("setAnswers(restored)"));
  assert.ok(learner.includes("if(data?.expired)"));
});

test("learner sign-in screen provides a safe verification resend action", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("async function resendVerification()"));
  assert.ok(app.includes("supabase.auth.resend({ type: 'signup'"));
  assert.ok(app.includes("Resend verification email"));
  assert.ok(app.includes("If this account still needs verification"));
});


test("M2 auth supports signup, verified sign-in, safe password recovery and verification resend", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("supabase.auth.signUp("));
  assert.ok(app.includes("supabase.auth.signInWithPassword("));
  assert.ok(app.includes("supabase.auth.resetPasswordForEmail("));
  assert.ok(app.includes("supabase.auth.resend({ type: 'signup'"));
  assert.ok(app.includes("If an account exists for this email"));
  assert.ok(app.includes("If this account still needs verification"));
  assert.ok(app.includes("onAuthStateChange"));
});

test("M2 password recovery requires matching minimum-length passwords and ends recovery session", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("function PasswordUpdate"));
  assert.ok(app.includes("password.length<8"));
  assert.ok(app.includes("password!==confirm"));
  assert.ok(app.includes("client.auth.updateUser({password})"));
  assert.ok(app.includes("setRecovery(false);await supabase.auth.signOut()"));
});

test("M3 platform administration is role-gated and school activation uses protected RPC", async () => {
  const app = await read("src/main.jsx");
  assert.ok(app.includes("['platform_owner','content_admin','support_admin'].includes(r.role)"));
  assert.ok(app.includes("if(!admin)return <><SchoolRegistration"));
  assert.ok(app.includes("client.rpc('k53_admin_set_school_status'"));
  assert.ok(app.includes("Platform administration is restricted to approved Ekhaya administrators"));
  assert.ok(!app.includes("platform_user_roles').insert"));
});

 
test("M2 learner portal loads and renders learner-owned assessment history", async () => {
  const portal = await read("src/LearnerPortal.jsx");
  assert.ok(portal.includes("client.from('test_submissions').select('id,total_questions,correct_answers,score_percent,passed,completed_at,test_sessions(test_template_id,test_templates(title))').eq('learner_user_id',user.id)"));
  assert.ok(portal.includes("setHistory(h.data||[])"));
  assert.ok(portal.includes("Test history"));
  assert.ok(portal.includes("history.map(item=>"));
  assert.ok(portal.includes("item.score_percent"));
  assert.ok(portal.includes("item.correct_answers"));
});


test('M2 learner profile can edit and save own full name with row ownership filter', async () => {
  const portal = await read('src/LearnerPortal.jsx');
  assert.ok(portal.includes('async function saveProfile(e)'));
  assert.ok(portal.includes("client.from('profiles').update({full_name:cleanName,updated_at:new Date().toISOString()}).eq('id',user.id).select('full_name').maybeSingle()"));
  assert.ok(portal.includes('Learner profile'));
  assert.ok(portal.includes('Edit profile'));
  assert.ok(portal.includes('Your learner profile has been updated.'));
  assert.ok(portal.includes('if(!cleanName){setError(\'Please enter your full name.\');return;}'));
});


test("M2 learner portal shows an honest performance summary derived from completed learner history", async () => {
  const portal = await read("src/LearnerPortal.jsx");
  assert.ok(portal.includes("history.reduce((sum,item)=>sum+Number(item.score_percent||0),0)/history.length"));
  assert.ok(portal.includes("history.filter(item=>item.passed).length"));
  assert.ok(portal.includes("Math.max(...history.map(item=>Number(item.score_percent||0)))"));
  assert.ok(portal.includes("Complete your first practice test to see your progress summary."));
});

test("M3 school dashboard summarizes tenant-scoped pass rate, learner results and suspended members", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(dashboard.includes("submissions.filter(s=>s.passed).length/submissions.length*100"));
  assert.ok(dashboard.includes("new Set(submissions.map(s=>s.learner_user_id)).size"));
  assert.ok(dashboard.includes("members.filter(m=>m.status==='suspended').length"));
  assert.ok(dashboard.includes("Pass rate"));
  assert.ok(dashboard.includes("Learners with results"));
});


test("school managers cannot elevate members to school admin; platform admin remains authorized", async () => {
  const migration = await read("supabase/migrations/20261217100000_k53_school_admin_role_elevation_hardening.sql");
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("role in ('instructor','learner')"));
  assert.ok(!migration.includes("role in ('school_admin','instructor','learner')"));
  assert.ok(migration.includes("private.can_manage_school(school_id)"));
  assert.ok(migration.includes("user_id <> (select auth.uid())"));
});


test("school dashboard role selector matches manager role-elevation policy", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const migration = await read("supabase/migrations/20261217100000_k53_school_admin_role_elevation_hardening.sql");
  assert.ok(dashboard.includes('<option value="instructor">Instructor</option>'));
  assert.ok(dashboard.includes('<option value="learner">Learner</option>'));
  assert.ok(!dashboard.includes('<option value="school_admin">School admin</option>'));
  assert.ok(dashboard.includes('School-admin elevation is reserved for platform administrators.'));
  assert.ok(migration.includes("role in ('instructor','learner')"));
});


test("school managers cannot change owner membership or elevate school-admin roles", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  const migration = await read("supabase/migrations/20261217100000_k53_school_admin_role_elevation_hardening.sql");
  assert.ok(dashboard.includes("row.role!=='school_owner'"));
  assert.ok(dashboard.includes('<option value="instructor">Instructor</option>'));
  assert.ok(dashboard.includes('<option value="learner">Learner</option>'));
  assert.ok(!dashboard.includes('<option value="school_admin">School admin</option>'));
  assert.ok(migration.includes("user_id <> (select auth.uid())"));
  assert.ok(migration.includes("role <> 'school_owner'"));
  assert.ok(migration.includes("role in ('instructor','learner')"));
  assert.ok(migration.includes("private.is_platform_admin()"));
});


test("M3 content release accepts 2–6 sequential options and requires one verified private answer key", async () => {
  const migration = await read("supabase/migrations/20261216184000_k53_variable_question_option_counts.sql");
  const publish = migration.slice(migration.indexOf("create or replace function public.k53_admin_publish_content_version"));
  assert.ok(publish.includes("count(*) from public.question_options o where o.question_id=q.id) not between 2 and 6"));
  assert.ok(publish.includes("not in ('A,B','A,B,C','A,B,C,D','A,B,C,D,E','A,B,C,D,E,F')"));
  assert.ok(publish.includes("count(*) from private.question_answer_keys k where k.question_id=q.id and k.is_correct=true)<>1"));
  assert.ok(publish.includes("Every question in the version must be approved before publishing"));
  assert.ok(publish.includes("duplicate question references exist in this content version"));
});

test("M3 imported question drafts retain provenance and cannot be approved without an answer key", async () => {
  const migration = await read("supabase/migrations/20261216180000_k53_imported_question_drafts.sql");
  const review = await read("supabase/migrations/20261216184000_k53_variable_question_option_counts.sql");
  assert.ok(migration.includes("source_reference"));
  assert.ok(migration.includes("status"));
  assert.ok(migration.includes("'draft',auth.uid()"));
  assert.ok(migration.includes("if v_correct_key is not null"));
  assert.ok(review.includes("private.question_answer_keys"));
  assert.ok(review.includes("exactly one answer key"));
  assert.ok(review.includes("Every selected question must be approved"));
});


test("M3 admin review and test-template actions release busy state after errors", async () => {
  const manager = await read("src/ContentManager.jsx");
  assert.ok(manager.includes("async function reviewSelectedQuestions(approved)"));
  assert.ok(manager.includes("try{const {error}=await client.rpc('k53_admin_review_question'"));
  assert.ok(manager.includes("Unexpected review error"));
  assert.ok(manager.includes("setNotice(done+' question(s) '+(approved?'approved':'rejected')+'.')"));
  assert.ok(manager.includes("try{await load()}catch(e){setError"));
  assert.ok(manager.includes("finally{setBusy(false)}"));
  assert.ok(manager.includes("Unexpected question review error"));
  assert.ok(manager.includes("Unexpected content publishing error"));
  const templates = await read("src/TestTemplateManager.jsx");
  assert.ok(templates.includes("Unexpected practice-test creation error"));
  assert.ok(templates.includes("Unexpected practice-test publishing error"));
  assert.ok(templates.includes("finally{setBusy(false)}"));
});


test("school dashboard catches load and member-operation failures and releases loading state", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(dashboard.includes("try{") && dashboard.includes("finally{setLoading(false)}"));
  assert.ok(dashboard.includes("Could not load school dashboard. Please refresh and try again."));
  assert.ok(dashboard.includes("Your session could not be verified. Please sign in again."));
  assert.ok(dashboard.includes("Learner could not be assigned. Please try again."));
  assert.ok(dashboard.includes("Assignment could not be removed. Please refresh and try again."));
  assert.ok(dashboard.includes("Membership could not be updated. Please try again."));
});


test("instructor workspace catches assignment/profile/result failures and releases loading state", async () => {
  const workspace = await read("src/InstructorWorkspace.jsx");
  assert.ok(workspace.includes("try{") && workspace.includes("finally{setLoading(false)}"));
  assert.ok(workspace.includes("Could not load instructor workspace. Please refresh and try again."));
  assert.ok(workspace.includes("if(pe)throw pe"));
  assert.ok(workspace.includes("if(re)throw re"));
  assert.ok(workspace.includes(".eq('instructor_user_id',user.id)"));
});


test("school branding catches domain, logo, save and test-assignment failures and releases busy state", async () => {
 const branding=await read("src/SchoolBranding.jsx");
 assert.ok(branding.includes("Could not load school domains. Please refresh and try again."));
 assert.ok(branding.includes("Could not assign practice test. Please retry."));
 assert.ok(branding.includes("Could not remove assigned practice test. Please retry."));
 assert.ok(branding.includes("Could not verify domain. Please retry."));
 assert.ok(branding.includes("Could not save school branding. Please retry."));
 assert.ok(branding.includes("Could not upload school logo. Please retry."));
 assert.ok(branding.includes("finally{setBusy(false)}"));
 assert.ok(branding.includes("finally{setLogoBusy(false)}"));
});

test("school email settings catches load, save, DNS verification and test-send failures", async () => {
 const email=await read("src/SchoolEmailSettings.jsx");
 assert.ok(email.includes("Could not load school email settings. Please refresh and try again."));
 assert.ok(email.includes("Could not save school email settings. Please try again."));
 assert.ok(email.includes("Could not verify sender domain. Please retry."));
 assert.ok(email.includes("Test email could not be sent. Please retry."));
 assert.ok(email.includes("finally{setBusy(false)}"));
 assert.ok(email.includes("finally{setTestBusy(false)}"));
});


test("K53 PDF question import save path reports thrown failures and always releases saving state", async () => {
 const importer=await read("src/TestPaperImport.jsx");
 assert.ok(importer.includes("Question import could not be saved. Refresh and retry; already saved drafts will remain in the bank."));
 assert.ok(importer.includes("finally { setSaving(false); }"));
 assert.ok(importer.includes("duplicate check failed."));
 assert.ok(importer.includes("imported answer keys remain blank"));
});


test("learner school workspace still resolves memberships when platform-role lookup fails closed", async () => {
 const app=await read("src/main.jsx");
 assert.ok(app.includes("const isPlatformAdmin=!role.error&&(role.data||[]).some(r=>['platform_owner','content_admin','support_admin'].includes(r.role))"));
 assert.ok(app.includes("if(role.error)setError('Could not verify platform role: '+role.error.message)"));
 assert.ok(app.includes("if(!isPlatformAdmin){"));
 assert.ok(app.includes("setWorkspaceResolved(true)"));
});


test("M4 school profile/status and membership role updates are restricted by column grants and policy", async () => {
  const migration = await read("supabase/migrations/20261216181000_k53_school_membership_role_hardening.sql");
  assert.ok(migration.includes("revoke update on public.schools from authenticated"));
  assert.ok(migration.includes("grant update (name,slug,branding,contact_email,contact_phone,updated_at) on public.schools to authenticated"));
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("k53_admin_set_school_status"));
  assert.ok(migration.includes("revoke update on public.school_memberships from authenticated"));
  assert.ok(migration.includes("user_id <> (select auth.uid())"));
  assert.ok(migration.includes("role <> 'school_owner'"));
  assert.ok(migration.includes("role in ('school_admin','instructor','learner')"));
});

test("M4 instructors can access only explicitly assigned learner assessment sessions and answers", async () => {
  const migration = await read("supabase/migrations/20261216183000_k53_instructor_assessment_scope_hardening.sql");
  assert.ok(migration.includes("school_instructor_learners"));
  assert.ok(migration.includes("il.instructor_user_id = (select auth.uid())"));
  assert.ok(migration.includes("il.learner_user_id = test_sessions.learner_user_id"));
  assert.ok(migration.includes("il.learner_user_id = s.learner_user_id"));
  assert.ok(migration.includes("learner_user_id = (select auth.uid())"));
  assert.ok(migration.includes("private.is_platform_admin()"));
  assert.ok(migration.includes("private.can_manage_school(school_id)"));
});


test("M4 school dashboard validates active instructor/learner membership and blocks duplicate assignments before insert", async () => {
  const dashboard = await read("src/SchoolDashboard.jsx");
  assert.ok(dashboard.includes("m.user_id===instructor&&m.role==='instructor'&&m.status==='active'"));
  assert.ok(dashboard.includes("m.user_id===learner&&m.role==='learner'&&m.status==='active'"));
  assert.ok(dashboard.includes("This learner is already assigned to that instructor."));
  assert.ok(dashboard.includes("if(assignments.some(a=>a.instructor_user_id===instructor&&a.learner_user_id===learner))"));
});
