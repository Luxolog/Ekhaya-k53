import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Render QA-only session primitives.
 * Login/signup are deliberately excluded until identity verification is wired.
 */
const TARGET = process.env.K53_DATABASE_TARGET;
if (TARGET !== "render-qa") {
  throw new Error("K53 session module is restricted to Render QA.");
}

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function createOpaqueSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token) {
  if (typeof token !== "string" || token.length < 40 || token.length > 200) {
    throw new Error("Invalid session token.");
  }
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function constantTimeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" ||
      !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Create a 7-day session. Only the token hash is stored; plaintext is returned once. */
export async function createSession(pool, userId, { userAgent = "" } = {}) {
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error("Invalid user ID.");
  }
  const token = createOpaqueSessionToken();
  const tokenHash = hashSessionToken(token);
  const userAgentHash = userAgent
    ? createHash("sha256").update(String(userAgent).slice(0, 1000)).digest("hex")
    : null;
  const result = await pool.query(
    `insert into k53_app.sessions (user_id, token_hash, expires_at, user_agent_hash)
     select id, $2, now() + ($3 * interval '1 second'), $4
       from k53_app.users
      where id = $1 and account_status = 'active'
     returning id, expires_at`,
    [userId, tokenHash, SESSION_TTL_SECONDS, userAgentHash]
  );
  if (!result.rowCount) throw new Error("Active user not found.");
  return { token, sessionId: result.rows[0].id, expiresAt: result.rows[0].expires_at };
}

/** Revoke only the session represented by the caller's valid bearer token. */
export async function revokeSession(pool, token) {
  let tokenHash;
  try { tokenHash = hashSessionToken(token); } catch { return false; }
  const result = await pool.query(
    `update k53_app.sessions
        set revoked_at = coalesce(revoked_at, now())
      where token_hash = $1 and revoked_at is null
      returning id`,
    [tokenHash]
  );
  return result.rowCount > 0;
}

/** Revoke all sessions for a user (e.g. security/admin action). */
export async function revokeAllUserSessions(pool, userId) {
  const result = await pool.query(
    `update k53_app.sessions
        set revoked_at = coalesce(revoked_at, now())
      where user_id = $1 and revoked_at is null and expires_at > now()
      returning id`,
    [userId]
  );
  return result.rowCount;
}

/** Accept only a live, non-revoked session belonging to an active account. */
export async function resolveSession(pool, token) {
  if (!token) return null;
  let tokenHash;
  try { tokenHash = hashSessionToken(token); } catch { return null; }
  const result = await pool.query(
    `select s.user_id, u.account_status
       from k53_app.sessions s
       join k53_app.users u on u.id = s.user_id
      where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()
      limit 1`,
    [tokenHash]
  );
  if (!result.rowCount || result.rows[0].account_status !== "active") return null;
  return { userId: result.rows[0].user_id };
}

export function bearerTokenFromRequest(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}
