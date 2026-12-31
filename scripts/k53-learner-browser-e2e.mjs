import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const baseUrl = "http://127.0.0.1:3000";
const learnerId = "10000000-0000-4000-8000-000000000001";
const schoolId = "70000000-0000-4000-8000-000000000001";
const testTemplateId = "60000000-0000-4000-8000-000000000001";
const questionId = "40000000-0000-4000-8000-000000000001";
const optionAId = "50000000-0000-4000-8000-000000000001";
const optionBId = "50000000-0000-4000-8000-000000000002";
const sessionId = "80000000-0000-4000-8000-000000000001";
const expiresAt = new Date(Date.now() + 25 * 60 * 1000).toISOString();
const user = {
  id: learnerId,
  email: "learner.e2e@example.invalid",
  aud: "authenticated",
  role: "authenticated",
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Synthetic E2E Learner" },
  created_at: new Date().toISOString()
};
const testTemplate = {
  id: testTemplateId,
  code: "E2E-SYNTH-001",
  title: "Synthetic K53 Practice Test",
  description: "A browser-only synthetic assessment fixture.",
  duration_minutes: 20,
  pass_mark_percent: 80,
  test_template_questions: [{
    question_id: questionId,
    display_order: 1,
    questions: {
      id: questionId,
      prompt: "Which option is the synthetic correct answer?",
      explanation: "This explanation is shown after the test has been submitted.",
      question_media: [],
      question_options: [
        { id: optionAId, option_key: "A", option_text: "Correct synthetic answer", question_media: [] },
        { id: optionBId, option_key: "B", option_text: "Incorrect synthetic answer", question_media: [] }
      ]
    }
  }]
};

let activeSession = false;
let savedDrafts = [];
let startCalls = 0;
let saveCalls = 0;
let submitCalls = 0;
let draftReadCalls = 0;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "apikey,authorization,content-type,x-client-info,prefer,accept,accept-profile,content-profile,range,x-k53-device-session"
};

async function respondJson(route, body, status = 200, extraHeaders = {}) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { ...corsHeaders, ...extraHeaders },
    body: JSON.stringify(body)
  });
}

async function respondHead(route) {
  await route.fulfill({
    status: 200,
    headers: { ...corsHeaders, "content-range": "0-0/1" },
    body: ""
  });
}

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"], {
  env: {
    ...process.env,
    VITE_SUPABASE_URL: "https://k53-browser-e2e.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "e2e-only-publishable-key"
  },
  stdio: "inherit"
});

let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(250);
  }
  assert.ok(ready, "Vite did not become ready within 15 seconds");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();

  await page.route("**/auth/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    if (request.url().includes("/token")) {
      await respondJson(route, {
        access_token: "e2e-access-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: "e2e-refresh-token",
        user
      });
      return;
    }
    if (request.url().includes("/user")) {
      await respondJson(route, user);
      return;
    }
    if (request.url().includes("/logout")) {
      await respondJson(route, {});
      return;
    }
    await respondJson(route, { message: "Unexpected auth endpoint in E2E test" }, 404);
  });

  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }

    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();

    if (pathname.includes("/rpc/")) {
      const rpc = pathname.split("/").pop();
      const body = request.postData() ? JSON.parse(request.postData()) : {};
      switch (rpc) {
        case "k53_register_device_session":
          await respondJson(route, { registered: true, replaced_previous_device: false });
          return;
        case "k53_renew_device_session":
          await respondJson(route, true);
          return;
        case "k53_revoke_device_session":
          await respondJson(route, null);
          return;
        case "k53_get_school_branding_by_domain":
        case "k53_join_school_by_domain":
          await respondJson(route, rpc === "k53_get_school_branding_by_domain" ? [] : null);
          return;
        case "k53_start_or_resume_school_test_session":
          assert.equal(body.p_school_id, schoolId);
          assert.equal(body.p_test_template_id, testTemplateId);
          startCalls++;
          activeSession = true;
          await respondJson(route, sessionId);
          return;
        case "k53_get_active_test_session":
          await respondJson(route, activeSession ? [{ id: sessionId, test_template_id: testTemplateId, expires_at: expiresAt, school_id: schoolId, status: "in_progress", learner_user_id: learnerId, created_at: new Date().toISOString() }] : null);
          return;
        case "k53_get_test_answer_drafts":
          draftReadCalls++;
          assert.equal(body.p_session_id, sessionId);
          assert.ok(!/is_correct|answer_key/i.test(JSON.stringify(savedDrafts)), "learner draft RPC leaked answer-key metadata");
          await respondJson(route, savedDrafts);
          return;
        case "k53_save_test_answer_draft":
          saveCalls++;
          assert.equal(body.p_session_id, sessionId);
          savedDrafts = [{ question_id: body.p_question_id, option_id: body.p_option_id }];
          await respondJson(route, null);
          return;
        case "k53_submit_test": {
          submitCalls++;
          assert.equal(body.p_session_id, sessionId);
          assert.deepEqual(body.p_answers, savedDrafts.map(row => ({ question_id: row.question_id, option_id: row.option_id })));
          activeSession = false;
          await respondJson(route, {
            session_id: sessionId,
            score_percent: 0,
            correct_answers: 0,
            total_questions: 1,
            passed: false,
            completed_at: new Date().toISOString(),
            already_submitted: false
          });
          return;
        }
        case "k53_get_test_review":
          await respondJson(route, [{
            question_id: questionId,
            prompt: testTemplate.test_template_questions[0].questions.prompt,
            explanation: testTemplate.test_template_questions[0].questions.explanation,
            selected_option: "Incorrect synthetic answer",
            correct_option: "Correct synthetic answer",
            is_correct: false
          }]);
          return;
        default:
          await respondJson(route, { message: "Unexpected RPC: " + rpc }, 404);
          return;
      }
    }

    const table = pathname.split("/").pop();
    if (method === "HEAD") {
      await respondHead(route);
      return;
    }
    if (table === "platform_user_roles") {
      await respondJson(route, []);
      return;
    }
    if (table === "school_memberships") {
      await respondJson(route, [{
        id: "90000000-0000-4000-8000-000000000001",
        school_id: schoolId,
        role: "learner",
        status: "active",
        schools: {
          id: schoolId,
          name: "Coki's Driving School",
          slug: "coki-driving",
          status: "active",
          branding: { primary_color: "#0b1726", secondary_color: "#16a477", accent_color: "#e4f6ef" }
        }
      }]);
      return;
    }
    if (table === "profiles") {
      await respondJson(route, { full_name: "Synthetic E2E Learner" });
      return;
    }
    if (table === "learner_entitlements") {
      await respondJson(route, {
        plan_code: "free",
        free_tests_granted: 3,
        free_tests_used: 0,
        paid_tests_quota: null,
        paid_tests_used: 0,
        billing_period_end: null,
        entitlement_status: "active"
      });
      return;
    }
    if (table === "school_test_learner_assignments") {
      await respondJson(route, [{ test_template_id: testTemplateId }]);
      return;
    }
    if (table === "school_test_templates") {
      await respondJson(route, [{ test_template_id: testTemplateId }]);
      return;
    }
    if (table === "test_templates") {
      assert.ok(!/is_correct|answer_key/i.test(JSON.stringify(testTemplate)), "learner test payload must not contain answer-key fields");
      await respondJson(route, [testTemplate]);
      return;
    }
    if (table === "questions") {
      await respondJson(route, [{ id: questionId, prompt: "Which option is the synthetic correct answer?", explanation: "This explanation is shown after the test has been submitted.", question_options: [{ id: optionAId, option_key: "A", option_text: "Correct synthetic answer" }, { id: optionBId, option_key: "B", option_text: "Incorrect synthetic answer" }], question_media: [] }]);
      return;
    }
    if (table === "question_media") {
      await respondJson(route, []);
      return;
    }
    if (table === "test_sessions") {
      if (url.searchParams.has("id")) {
        await respondJson(route, { id: sessionId, expires_at: expiresAt });
        return;
      }
      if (url.searchParams.get("status") === "eq.in_progress" && activeSession) {
        await respondJson(route, {
          id: sessionId,
          test_template_id: testTemplateId,
          expires_at: expiresAt,
          school_id: schoolId
        });
        return;
      }
      await respondJson(route, null);
      return;
    }
    await respondJson(route, { message: "Unexpected REST table: " + table }, 404);
  });

  await page.goto(baseUrl + "/login", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").waitFor({ timeout: 15000 });
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password").fill("Synthetic-Password-123!");
  await page.getByRole("button", { name: /Sign in/ }).click();

  await page.getByRole("heading", { name: "Ready to practise?" }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "Available practice tests" }).waitFor();
  await page.getByText("Coki's Driving School", { exact: true }).waitFor();
  await page.getByText("Synthetic K53 Practice Test", { exact: true }).waitFor();

  await page.getByRole("button", { name: /Start practice test/ }).click();
  await page.getByText("QUESTION 1 / 1").waitFor();
  assert.equal(await page.getByText("Correct answer", { exact: true }).count(), 0, "correct answer must not be shown before submission");

  await page.locator(".answer-option").filter({ hasText: "Incorrect synthetic answer" }).click();
  await page.locator(".answer-option.selected").filter({ hasText: "Incorrect synthetic answer" }).waitFor();
  for (let attempt = 0; attempt < 40 && saveCalls === 0; attempt++) await delay(50);
  assert.equal(saveCalls, 1, "answer save RPC must finish before refresh recovery is tested");
  await page.reload();
  await page.getByText("QUESTION 1 / 1").waitFor({ timeout: 15000 });
  await page.locator(".answer-option.selected").filter({ hasText: "Incorrect synthetic answer" }).waitFor();

  await page.getByRole("button", { name: /Finish and submit/ }).click();
  await page.getByText("TEST COMPLETED", { exact: true }).waitFor({ timeout: 15000 });
  const score = await page.locator(".result-score").textContent();
  assert.match(score || "", /0/);
  await page.getByText("Correct answer", { exact: true }).waitFor();
  await page.getByText("Correct synthetic answer", { exact: true }).waitFor();

  assert.equal(startCalls, 1, "refresh must resume the existing attempt, not create another session");
  assert.equal(saveCalls, 1, "selected answer should be durably saved once");
  assert.equal(submitCalls, 1, "learner should submit once");
  assert.ok(draftReadCalls >= 2, "drafts should load at start and after browser refresh");

  const screenshotPath = path.join(process.env.RUNNER_TEMP || "/tmp", "k53-learner-browser-e2e.png");
  await mkdir(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log("PASS: learner sign-in → practice library → timed test → saved answer → refresh recovery → submission → post-submit review.");
  console.log("Evidence screenshot: " + screenshotPath);
  await browser.close();
} catch (error) {
  console.error(error);
  if (browser) await browser.close();
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
