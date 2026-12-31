import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const portal = await readFile(new URL("../src/RenderQAPortal.jsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
const client = await readFile(new URL("../src/renderQaClient.js", import.meta.url), "utf8");
const api = await readFile(new URL("./render-qa-api.mjs", import.meta.url), "utf8");

test("Render QA portal is explicit, opt-in and separate from default Supabase workspace", () => {
  assert.match(app, /import RenderQAPortal from '\.\/RenderQAPortal'/);
  assert.match(app, /get\('renderqa'\)==='1'/);
  assert.match(app, /return <RenderQAPortal\/>/);
  assert.match(client, /VITE_RENDER_QA_ENABLED === "true"/);
  assert.match(portal, /Render QA workspace/);
  assert.match(portal, /isolated QA/i);\n  assert.match(portal, /registerRenderQaAccount/);\n  assert.match(portal, /verifyRenderQaEmail/);
});

test("Render QA portal exchanges verified identity and never stores token persistently", () => {
  assert.match(portal, /loginRenderQaSession\(authEmail,authPassword\)/);
  assert.match(portal, /renderQaRequest\("\/api\/schools"/);
  assert.match(client, /let renderQaSessionToken = null/);\n  assert.match(client, /\/api\/auth\/login/);
  assert.doesNotMatch(client, /localStorage\\s*\\.|sessionStorage\\s*\\./);
});

test("Render QA API CORS is locked to one configured HTTPS frontend origin", () => {
  assert.match(api, /K53_RENDER_QA_FRONTEND_ORIGIN/);
  assert.match(api, /origin !== qaFrontendOrigin/);
  assert.match(api, /Access-Control-Allow-Origin/);
  assert.doesNotMatch(api, /Access-Control-Allow-Origin", "\*"/);
  assert.match(api, /render_qa_origin_not_allowed/);
});
