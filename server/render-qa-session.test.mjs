import test from "node:test";
import assert from "node:assert/strict";
import {
  createOpaqueSessionToken,
  hashSessionToken,
  constantTimeHexEqual,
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
