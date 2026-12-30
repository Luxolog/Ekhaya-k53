import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import {
  createSupabaseUserVerifier,
  createRenderQaAuthBridgeRouter,
  upsertVerifiedSupabaseIdentity,
} from "./render-qa-auth-bridge.mjs";

test("Supabase Auth user endpoint verifies access token and confirmed email before mapping", async () => {
  let request;
  const verify = createSupabaseUserVerifier({
    authUrl: "https://project.supabase.co",
    publishableKey: "public-key-value",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({
        id: "supabase-subject",
        email: "Person@Example.com",
        email_confirmed_at: "2026-12-01T00:00:00Z",
        user_metadata: { full_name: "Person Name" },
      }) };
    },
  });
  const identity = await verify("user-access-token");
  assert.equal(request.url, "https://project.supabase.co/auth/v1/user");
  assert.equal(request.options.headers.apikey, "public-key-value");
  assert.equal(request.options.headers.authorization, "Bearer user-access-token");
  assert.deepEqual(identity, {
    subject: "supabase-subject",
    email: "person@example.com",
    displayName: "Person Name",
  });
});

test("Supabase verifier rejects unconfirmed, anonymous, and rejected tokens", async () => {
  const verifier = (user, ok = true) => createSupabaseUserVerifier({
    authUrl: "https://project.supabase.co",
    publishableKey: "key",
    fetchImpl: async () => ({ ok, json: async () => user }),
  });
  await assert.rejects(verifier({ id: "id", email: "x@y.z" })("token"));
  await assert.rejects(verifier({ id: "id", email: "x@y.z", email_confirmed_at: "now", is_anonymous: true })("token"));
  await assert.rejects(verifier({}, false)("token"));
  assert.throws(() => createSupabaseUserVerifier({ authUrl: "", publishableKey: "" }));
});

test("identity mapping is transactional and links only verified provider subject/email", async () => {
  const calls = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/select i\.user_id/.test(sql)) return { rowCount: 0, rows: [] };
      if (/insert into k53_app\.users/.test(sql)) return { rowCount: 1, rows: [{ id: "render-user-id" }] };
      if (/insert into k53_app\.auth_identities/.test(sql)) return { rowCount: 1, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pool = { connect: async () => client };
  const id = await upsertVerifiedSupabaseIdentity(pool, {
    subject: "auth-user-123",
    email: "confirmed@example.com",
    displayName: "Confirmed User",
  });
  assert.equal(id, "render-user-id");
  assert.equal(calls[0].sql, "begin");
  assert.equal(calls.at(-1).sql, "commit");
  const identityInsert = calls.find(call => /insert into k53_app\.auth_identities/.test(call.sql));
  assert.deepEqual(identityInsert.params, ["render-user-id", "supabase", "auth-user-123"]);
  assert.match(identityInsert.sql, /email_verified\)\s*values.*true/s);
});

test("bridge endpoint requires bearer token and returns only opaque Render session", async () => {
  const app = express();
  app.use(express.json());
  const pool = { connect: async () => ({\n    query: async (sql) => {\n      if (/select i\\.user_id/.test(sql)) return { rowCount: 0, rows: [] };\n      if (/insert into k53_app\\.users/.test(sql)) return { rowCount: 1, rows: [{ id: "render-user-id" }] };\n      return { rowCount: 1, rows: [] };\n    },\n    release() {},\n  }) };\n  app.use("/api/auth", createRenderQaAuthBridgeRouter(pool, {
    verifyToken: async token => {
      assert.equal(token, "supabase-token");
      return { subject: "sub", email: "a@b.com", displayName: "A" };
    },
    createRenderSession: async (_pool, userId) => ({ token: "render-opaque-session", expiresAt: "future" }),
  }));
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const denied = await fetch(`${base}/api/auth/bridge`, { method: "POST" });
    assert.equal(denied.status, 401);
    const accepted = await fetch(`${base}/api/auth/bridge`, {
      method: "POST",
      headers: { authorization: "Bearer supabase-token" },
    });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.headers.get("cache-control"), "no-store");
    assert.deepEqual(await accepted.json(), {
      accessToken: "render-opaque-session",
      expiresAt: "future",
      userId: "render-user-id",
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
