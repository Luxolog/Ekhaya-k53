import test from "node:test";
import assert from "node:assert/strict";
import {
  createOpaqueSessionToken,
  hashSessionToken,
  constantTimeHexEqual,
  createSession,
  revokeSession,
  revokeAllUserSessions,
  resolveSession,
} from "./render-qa-session.mjs";

test("session token is high entropy opaque material and hashes consistently", () => {
  const token = createOpaqueSessionToken();
  assert.equal(typeof token, "string");
  assert.ok(token.length >= 40);
  const hash = hashSessionToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hashSessionToken(token), hash);
  assert.notEqual(hash, token);
});

test("session token hashes differ for different tokens", () => {
  assert.notEqual(hashSessionToken(createOpaqueSessionToken()), hashSessionToken(createOpaqueSessionToken()));
});

test("constant-time hash comparison validates format and equality", () => {
  const a = hashSessionToken(createOpaqueSessionToken());
  const b = hashSessionToken(createOpaqueSessionToken());
  assert.equal(constantTimeHexEqual(a, a), true);
  assert.equal(constantTimeHexEqual(a, b), false);
  assert.equal(constantTimeHexEqual("bad", a), false);
});

test("rejects malformed session tokens before hashing", () => {
  assert.throws(() => hashSessionToken("short"));
  assert.throws(() => hashSessionToken(""));
  assert.throws(() => hashSessionToken(null));
});

test("createSession stores only token hash and returns token once with expiry", async () => {
  let call;
  const pool = { query: async (sql, params) => {
    call = { sql, params };
    return { rowCount: 1, rows: [{ id: "session-id", expires_at: "later" }] };
  }};
  const created = await createSession(pool, "123e4567-e89b-12d3-a456-426614174000", { userAgent: "test agent" });
  assert.ok(created.token.length >= 40);
  assert.equal(created.sessionId, "session-id");
  assert.equal(created.expiresAt, "later");
  assert.equal(call.params[1], hashSessionToken(created.token));
  assert.notEqual(call.params[1], created.token);
  assert.match(call.sql, /account_status = 'active'/);
});

test("createSession rejects invalid ID and inactive/missing user", async () => {
  await assert.rejects(() => createSession({ query: async () => ({ rowCount: 0, rows: [] }) }, "bad-id"));
  await assert.rejects(() => createSession({ query: async () => ({ rowCount: 0, rows: [] }) }, "123e4567-e89b-12d3-a456-426614174000"));
});

test("revokeSession hashes token and returns whether a row was revoked", async () => {
  let params;
  const pool = { query: async (_sql, p) => { params = p; return { rowCount: 1, rows: [{ id: "s" }] }; } };
  const token = createOpaqueSessionToken();
  assert.equal(await revokeSession(pool, token), true);
  assert.equal(params[0], hashSessionToken(token));
  assert.equal(await revokeSession(pool, "bad"), false);
});

test("revokeAllUserSessions updates only unrevoked unexpired sessions", async () => {
  let sql;
  const pool = { query: async (s) => { sql = s; return { rowCount: 3, rows: [{}, {}, {}] }; } };
  assert.equal(await revokeAllUserSessions(pool, "user-id"), 3);
  assert.match(sql, /user_id = \$1/);
  assert.match(sql, /revoked_at is null/);
  assert.match(sql, /expires_at > now\(\)/);
});

test("resolveSession rejects malformed token and accepts only active accounts", async () => {
  const pool = { query: async () => ({ rowCount: 1, rows: [{ user_id: "u", account_status: "active" }] }) };
  assert.equal(await resolveSession(pool, "bad"), null);
  assert.deepEqual(await resolveSession(pool, createOpaqueSessionToken()), { userId: "u" });
  const inactive = { query: async () => ({ rowCount: 1, rows: [{ user_id: "u", account_status: "suspended" }] }) };
  assert.equal(await resolveSession(inactive, createOpaqueSessionToken()), null);
});
