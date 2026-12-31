import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("school invitation acceptance waits for authenticated device session readiness", async () => {
  const app = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
  const marker = app.indexOf("const token=new URLSearchParams(window.location.search).get('invite')");
  const effectStart = app.lastIndexOf("useEffect(()=>{", marker);
  const effectEnd = app.indexOf(" },[session,deviceReady]);", marker) + " },[session,deviceReady]);".length;
  const acceptance = app.slice(effectStart, effectEnd);
  assert.ok(acceptance.includes("if(!session || !deviceReady)return;"));
  assert.ok(acceptance.includes("k53-school-invitations"));
  assert.ok(app.includes(" },[session,deviceReady]);"), "effect must rerun when device registration finishes");
});

test("invitation acceptance keeps the secure token in the URL until server acceptance succeeds", async () => {
  const app = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
  const acceptance = app.slice(app.indexOf("const token=new URLSearchParams(window.location.search).get('invite')"), app.indexOf("useEffect(()=>{\n   if(!session || !deviceReady)return;", app.indexOf("const token=new URLSearchParams(window.location.search).get('invite')")));
  assert.ok(acceptance.indexOf("if(error||data?.error)") < acceptance.indexOf("window.history.replaceState"));
  assert.ok(acceptance.includes("window.history.replaceState({},'',window.location.pathname)"));
});
