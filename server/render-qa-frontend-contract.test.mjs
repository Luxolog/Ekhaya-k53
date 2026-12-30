import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const portal = await readFile(new URL("../src/RenderQAPortal.jsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
const client = await readFile(new URL("../src/renderQaClient.js", import.meta.url), "utf8");

test("Render QA portal is explicit, opt-in and separate from default Supabase workspace", () => {
  assert.match(app, /import RenderQAPortal from '\.\/RenderQAPortal'/);
  assert.match(app, /get\('renderqa'\)==='1'/);
  assert.match(app, /return <RenderQAPortal supabase=\{supabase\}/);
  assert.match(client, /VITE_RENDER_QA_ENABLED === "true"/);
  assert.match(portal, /Render QA workspace/);
  assert.match(portal, /isolated QA/);
});

test("Render QA portal exchanges verified identity and never stores token persistently", () => {
  assert.match(portal, /exchangeForRenderQaSession\(supabase\)/);
  assert.match(portal, /renderQaRequest\("\/api\/schools"/);
  assert.match(client, /renderQaSessionToken = null/);
  assert.doesNotMatch(client, /localStorage|sessionStorage/);
});
