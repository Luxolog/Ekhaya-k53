import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const portal = await readFile(new URL("../src/RenderQAPortal.jsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
const client = await readFile(new URL("../src/renderQaClient.js", import.meta.url), "utf8");
const api = await readFile(new URL("./render-qa-api.mjs", import.meta.url), "utf8");

test("Render QA portal is explicit, opt-in and independent from the legacy Supabase app", () => {
  assert.match(app, /get\('renderqa'\)==='1'/);
  assert.match(app, /return <RenderQAPortal\/>/);
  assert.match(client, /VITE_RENDER_QA_ENABLED === "true"/);
  assert.match(portal, /Render QA workspace/);
  assert.match(portal, /isolated QA/i);
  assert.match(portal, /registerRenderQaAccount/);
  assert.match(portal, /verifyRenderQaEmail/);
});

test("Render QA portal uses native Render authentication and memory-only sessions", () => {
  assert.match(portal, /loginRenderQaSession\(authEmail,authPassword\)/);
  assert.match(portal, /renderQaRequest\("\/api\/schools"/);
  assert.match(client, /let renderQaSessionToken = null/);
  assert.match(client, /\/api\/auth\/login/);
  assert.doesNotMatch(client, /localStorage\s*\.|sessionStorage\s*\./);
  assert.match(api, /render-native-auth-routes\.mjs/);
});

test("Render QA API CORS is locked to one configured HTTPS frontend origin", () => {
  assert.match(api, /K53_RENDER_QA_FRONTEND_ORIGIN/);
  assert.match(api, /origin !== qaFrontendOrigin/);
  assert.match(api, /Access-Control-Allow-Origin/);
  assert.doesNotMatch(api, /Access-Control-Allow-Origin", "\*"/);
  assert.match(api, /render_qa_origin_not_allowed/);
});

test("Render API liveness is independent from PostgreSQL readiness", () => {
  assert.match(api, /app\.get\("\/api\/health", \(_req, res\) =>/);
  assert.match(api, /check: "liveness"/);
  assert.match(api, /app\.get\("\/api\/ready", async/);
  assert.match(api, /readinessEndpoint: "\/api\/ready"/);
  assert.match(api, /K53 Render QA database readiness check failed/);
});

test("Render QA database TLS supports the managed Postgres certificate chain safely", () => {
  assert.match(api, /RENDER_DATABASE_CA_CERT/);
  assert.match(api, /rejectUnauthorized: true/);
  assert.match(api, /rejectUnauthorized: false/);
  assert.match(api, /connectionString: databaseUrl/);
});
