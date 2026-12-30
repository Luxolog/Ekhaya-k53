import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Render QA-only session primitives.
 *
 * This module deliberately does not expose login/signup routes. Callers must
 * authenticate the user using a reviewed identity provider or credential
 * verifier, then create a session. It is not a complete auth implementation.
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
      !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) {
    return false;
  }
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Resolve a bearer token against persisted session rows.
 * A DB row is accepted only if not revoked, not expired, and its user is active.
 * This returns the minimal identity; role/school permissions must be loaded
 * and checked separately for every protected operation.
 */
export async function resolveSession(pool, token) {
  if (!token) return null;
  let tokenHash;
  try {
    tokenHash = hashSessionToken(token);
  } catch {
    return null;
  }

  const result = await pool.query(
    `select s.user_id, u.account_status
       from k53_app.sessions s
       join k53_app.users u on u.id = s.user_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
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
