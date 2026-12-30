import test from "node:test";
import assert from "node:assert/strict";
import { requireSchoolRole } from "./render-qa-authz.mjs";

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("school role middleware denies missing actor or school route id", async () => {
  const middleware = requireSchoolRole({ query: async () => ({ rowCount: 0, rows: [] }) }, ["admin"]);
  const res = responseRecorder();
  await middleware({ params: {}, k53Actor: null }, res, () => assert.fail("next should not run"));
  assert.equal(res.statusCode, 403);
});

test("school role middleware denies inactive or absent membership", async () => {
  const pool = { query: async (_sql, params) => {
    assert.deepEqual(params, ["school-1", "user-1"]);
    return { rowCount: 0, rows: [] };
  } };
  const middleware = requireSchoolRole(pool, ["owner", "admin"]);
  const res = responseRecorder();
  await middleware({ params: { schoolId: "school-1" }, k53Actor: { userId: "user-1" } }, res, () => assert.fail("next should not run"));
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.body, { error: "school_access_denied" });
});

test("school role middleware denies role outside route allowlist", async () => {
  const pool = { query: async () => ({ rowCount: 1, rows: [{ role: "instructor", school_status: "active" }] }) };
  const middleware = requireSchoolRole(pool, ["owner", "admin"]);
  const res = responseRecorder();
  await middleware({ params: { schoolId: "school-1" }, k53Actor: { userId: "user-1" } }, res, () => assert.fail("next should not run"));
  assert.equal(res.statusCode, 403);
});

test("school role middleware attaches DB-confirmed membership and calls next", async () => {
  const pool = { query: async () => ({ rowCount: 1, rows: [{ role: "admin", school_status: "active" }] }) };
  const middleware = requireSchoolRole(pool, ["owner", "admin"]);
  const req = { params: { schoolId: "school-1" }, k53Actor: { userId: "user-1" } };
  const res = responseRecorder();
  let called = false;
  await middleware(req, res, () => { called = true; });
  assert.equal(called, true);
  assert.deepEqual(req.k53SchoolMembership, { schoolId: "school-1", role: "admin" });
});

test("school role middleware reports authorization service failures without leaking details", async () => {
  const pool = { query: async () => { throw new Error("secret DB detail"); } };
  const middleware = requireSchoolRole(pool, ["admin"]);
  const res = responseRecorder();
  await middleware({ params: { schoolId: "school-1" }, k53Actor: { userId: "user-1" } }, res, () => assert.fail("next should not run"));
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: "authorization_unavailable" });
});

test("rejects invalid role allowlists at middleware setup", () => {
  assert.throws(() => requireSchoolRole({ query: async () => ({}) }, ["root"]));
  assert.throws(() => requireSchoolRole({ query: async () => ({}) }, []));
});
