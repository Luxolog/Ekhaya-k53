import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const appUrl = "http://127.0.0.1:3000";
const postgrestUrl = "http://127.0.0.1:3001";
const jwtSecret = process.env.K53_TEST_JWT_SECRET;
assert.ok(jwtSecret && jwtSecret.length >= 32, "K53_TEST_JWT_SECRET must be set to a test-only secret");

const learnerId = "14000000-0000-4000-8000-000000000001";
const schoolId = "74000000-0000-4000-8000-000000000001";
const user = {
  id: learnerId,
  email: "postgrest-learner@example.invalid",
  aud: "authenticated",
  role: "authenticated",
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Synthetic PostgREST Learner" },
  created_at: new Date().toISOString()
};

const base64url = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const header = base64url({ alg: "HS256", typ: "JWT" });
const now = Math.floor(Date.now() / 1000);
const payload = base64url({
  aud: "authenticated",
  role: "authenticated",
  sub: learnerId,
  iat: now,
  exp: now + 3600,
  iss: "k53-disposable-ci"
});
const signingInput = header + "." + payload;
const signature = createHmac("sha256", jwtSecret).update(signingInput).digest("base64url");
const accessToken = signingInput + "." + signature;
// PostgREST is configured with PGRST_JWT_AUD=authenticated, so even the anon-role
// API key must carry that audience. Role remains anon to preserve public/RLS behavior.
const anonPayload = base64url({ aud: "authenticated", role: "anon", iat: now, exp: now + 3600, iss: "k53-disposable-ci" });
const anonSigningInput = header + "." + anonPayload;
const anonSignature = createHmac("sha256", jwtSecret).update(anonSigningInput).digest("base64url");
const anonKey = anonSigningInput + "." + anonSignature;

// Probe the real REST/RLS path before opening the browser so CI output identifies
// JWT, policy or embedded school-relationship failures directly.
const membershipProbe = await fetch(
  postgrestUrl + "/school_memberships?select=id,school_id,role,status,schools(id,name,slug,status,branding)&user_id=eq." + learnerId + "&status=eq.active",
  { headers: { apikey: anonKey, authorization: "Bearer " + accessToken, "x-k53-device-session": "ci-only-device-token-00000000000000000000000000000000", "accept-profile": "public" } }
);
const membershipProbeText = await membershipProbe.text();
console.log("PostgREST learner membership probe:", membershipProbe.status, membershipProbeText);
assert.equal(membershipProbe.status, 200, "PostgREST learner membership probe must be authorised");
const membershipProbeRows = JSON.parse(membershipProbeText);
assert.equal(membershipProbeRows.length, 1, "synthetic learner must see exactly one active school membership");
assert.equal(membershipProbeRows[0].schools?.name, "Coki Driving School", "learner must be able to read their school identity");

// Exercise the start/resume lock with two genuinely concurrent HTTP requests.
// Both requests use the same signed synthetic learner JWT and disposable DB.
const concurrentStart = () => fetch(postgrestUrl + "/rpc/k53_start_or_resume_school_test_session", {
  method: "POST",
  headers: {
    apikey: anonKey,
    authorization: "Bearer " + accessToken,
    "x-k53-device-session": "ci-only-device-token-00000000000000000000000000000000",
    "content-type": "application/json",
    "accept-profile": "public",
    "content-profile": "public"
  },
  body: JSON.stringify({
    p_school_id: schoolId,
    p_test_template_id: "64000000-0000-4000-8000-000000000001"
  })
});
const concurrentStarts = await Promise.all([concurrentStart(), concurrentStart()]);
const concurrentBodies = await Promise.all(concurrentStarts.map(async response => ({
  status: response.status,
  body: await response.text()
})));
for (const response of concurrentBodies) {
  assert.equal(response.status, 200, "concurrent start/resume request must succeed: " + response.body);
}
const concurrentSessionIds = concurrentBodies.map(response => JSON.parse(response.body));
assert.ok(typeof concurrentSessionIds[0] === "string", "start/resume RPC must return a session UUID");
assert.equal(concurrentSessionIds[0], concurrentSessionIds[1],
  "parallel start/resume requests must return the same active session");
console.log("PASS: two concurrent start/resume requests returned one session:", concurrentSessionIds[0]);

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "apikey,authorization,content-type,x-client-info,prefer,accept,accept-profile,content-profile,range,x-k53-device-session",
  "access-control-expose-headers": "content-range,preference-applied"
};

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"], {
  env: {
    ...process.env,
    VITE_SUPABASE_URL: postgrestUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: anonKey
  },
  stdio: "inherit"
});

let browser;
let page;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(appUrl);
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(250);
  }
  assert.ok(ready, "Vite did not become ready within 15 seconds");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  page = await browser.newPage();
  page.on("console", message => console.log("BROWSER CONSOLE", message.type(), message.text()));
  page.on("pageerror", error => console.log("BROWSER PAGE ERROR", error.message));
  page.on("requestfailed", request => console.log("BROWSER REQUEST FAILED", request.url(), request.failure()?.errorText));
  page.on("response", async response => {
    const isRest = response.url().includes("/rest/v1/");
    const isTracked = /\/rest\/v1\/(school_memberships|schools|profiles|learner_entitlements|school_test_templates|school_test_learner_assignments|test_templates|test_template_questions|questions|question_options)/.test(response.url());
    if (isRest && (isTracked || response.status() >= 400)) {
      try {
        const body = (await response.text()).slice(0, 2400);
        console.log("BROWSER REST", response.status(), response.url(), body);
      } catch {}
    }
  });
  let startCalls = 0;
  let saveCalls = 0;
  let draftReads = 0;
  let submitCalls = 0;
  let answerKeyLeak = false;
  const payloadChecks = [];

  await page.route("**/auth/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    if (request.url().includes("/token")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify({
          access_token: accessToken,
          token_type: "bearer",
          expires_in: 3600,
          expires_at: now + 3600,
          refresh_token: "disposable-refresh-token",
          user
        })
      });
      return;
    }
    if (request.url().includes("/user")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify(user)
      });
      return;
    }
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify({ message: "Unexpected auth endpoint in integrated E2E" })
    });
  });

  // Fulfil CORS preflight locally; all actual REST/RPC requests are proxied to the
  // disposable PostgREST instance backed by the migrated PostgreSQL service.
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const target = new URL(route.request().url());
    // Supabase JS prefixes REST/RPC calls with /rest/v1; standalone PostgREST
    // serves the same resources from its root path.
    target.pathname = target.pathname.replace(/^\/rest\/v1(?=\/|$)/, "") || "/";
    const response = await route.fetch({ url: target.toString() });
    await route.fulfill({
      response,
      headers: { ...response.headers(), "access-control-allow-origin": "*" }
    });
  });

  page.on("request", request => {
    const url = request.url();
    if (url.includes("/rpc/k53_start_or_resume_school_test_session")) startCalls++;
    if (url.includes("/rpc/k53_save_test_answer_draft")) saveCalls++;
    if (url.includes("/rpc/k53_get_test_answer_drafts")) draftReads++;
    if (url.includes("/rpc/k53_submit_test")) submitCalls++;
  });
  page.on("response", response => {
    if (response.url().includes("/rest/v1/test_templates") ||
        response.url().includes("/rpc/k53_get_test_answer_drafts")) {
      payloadChecks.push(response.text().then(body => {
        if (/"is_correct"|"answer_key"/i.test(body)) answerKeyLeak = true;
      }).catch(() => {}));
    }
  });

  await page.goto(appUrl + "/login", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password").fill("Synthetic-Password-123!");
  await page.getByRole("button", { name: /Sign in/ }).click();

  // The concurrency probe created an active session before browser login, so a
  // learner can correctly be restored straight into the player without ever
  // rendering the practice-library heading. Wait for either valid landing state.
  const libraryHeading = page.getByRole("heading", { name: "Ready to practise?" });
  const restoredQuestionPlayer = page.getByText("QUESTION 1 / 1");
  await Promise.race([
    libraryHeading.waitFor({ timeout: 30000 }),
    restoredQuestionPlayer.waitFor({ timeout: 30000 })
  ]);
  const startOrResume = page.locator(".test-card button.primary.full");
  // The portal initially renders its library shell before refresh() resolves.
  // In this fixture a concurrent server probe has already created an attempt,
  // so refresh may restore the player and unmount the library during that
  // transient render. Wait for a stable actionable state, not the shell heading.
  await Promise.race([
    restoredQuestionPlayer.waitFor({ timeout: 30000 }),
    startOrResume.first().waitFor({ state: "visible", timeout: 30000 })
  ]);
  // Session restoration can race the library render. Re-check the player
  // immediately before clicking; if it has already resumed, don't click a
  // library control that has just been unmounted.
  if (!(await restoredQuestionPlayer.isVisible().catch(() => false))) {
    await page.getByRole("heading", { name: "Available practice tests" }).waitFor({ timeout: 10000 });
    await page.getByText("Synthetic Postgrest Practice Test", { exact: true }).waitFor({ timeout: 10000 });
    await startOrResume.first().waitFor({ state: "visible", timeout: 10000 });
    if (!(await restoredQuestionPlayer.isVisible().catch(() => false))) {
      await startOrResume.first().click({ timeout: 10000 });
    }
  }
  await restoredQuestionPlayer.waitFor({ timeout: 20000 });
  assert.equal(await page.getByText("Correct answer", { exact: true }).count(), 0,
    "answer review must not appear before submission");

  const saveResponse = page.waitForResponse(response =>
    response.url().includes("/rpc/k53_save_test_answer_draft") && response.ok()
  );
  await page.locator(".answer-option").filter({ hasText: "Incorrect synthetic answer" }).click();
  await saveResponse;
  await page.locator(".answer-option.selected").filter({ hasText: "Incorrect synthetic answer" }).waitFor();

  await page.reload();
  await page.getByText("QUESTION 1 / 1").waitFor({ timeout: 20000 });
  await page.locator(".answer-option.selected").filter({ hasText: "Incorrect synthetic answer" }).waitFor();

  const submitResponse = page.waitForResponse(response =>
    response.url().includes("/rpc/k53_submit_test") && response.ok()
  );
  await page.getByRole("button", { name: /Finish and submit/ }).click();
  const submitted = await submitResponse;
  const submission = await submitted.json();
  assert.equal(submission.score_percent, 0, "score must come from the database answer key");
  assert.equal(submission.correct_answers, 0);
  assert.equal(submission.total_questions, 1);

  await page.getByText("TEST COMPLETED", { exact: true }).waitFor({ timeout: 15000 });
  await page.getByText("Correct answer", { exact: true }).waitFor();
  await page.getByText("Correct synthetic answer", { exact: true }).waitFor();

  assert.ok(startCalls <= 1, "the browser must reuse the pre-created session or start it once; refresh must not create another");
  assert.equal(saveCalls, 1, "answer draft should be saved once");
  assert.ok(draftReads >= 2, "draft RPC should run at start and after refresh");
  assert.equal(submitCalls, 1, "one browser submission should create one server submission");
  await Promise.all(payloadChecks);
  assert.equal(answerKeyLeak, false, "answer-key metadata must not appear in learner test/draft responses");

  const screenshotPath = path.join(process.env.RUNNER_TEMP || "/tmp", "k53-learner-postgrest-e2e.png");
  await mkdir(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log("PASS: browser → Supabase-compatible Auth JWT → PostgREST → PostgreSQL → server scoring → answer review.");
  console.log("Evidence screenshot: " + screenshotPath);
  // Finish outstanding intercepted REST requests before closing the browser.
  // route.fetch() can otherwise reject with TargetClosedError after a successful journey.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await browser.close();
} catch (error) {
  console.error(error);
  if (page) {
    try {
      console.error("BROWSER FAILURE DIAGNOSTICS", JSON.stringify({ url: page.url(), title: await page.title(), bodyText: (await page.locator("body").innerText()).slice(0, 6000) }));
      const screenshotPath = path.join(process.env.RUNNER_TEMP || "/tmp", "k53-learner-postgrest-e2e-failure.png");
      await mkdir(path.dirname(screenshotPath), { recursive: true });
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.error("Failure screenshot: " + screenshotPath);
    } catch (diagnosticError) { console.error("Unable to capture browser diagnostics:", diagnosticError.message); }
  }
  if (browser) {
    if (page) await page.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
    await browser.close();
  }
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
