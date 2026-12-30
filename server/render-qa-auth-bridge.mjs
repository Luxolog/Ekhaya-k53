import express from "express";
import { createSession } from "./render-qa-session.mjs";

const PROVIDER = "supabase";

export function createSupabaseUserVerifier({
  authUrl = process.env.SUPABASE_AUTH_URL,
  publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY,
  fetchImpl = fetch,
} = {}) {
  if (!authUrl || !publishableKey || !/^https:\/\//i.test(authUrl)) {
    throw new Error("Supabase bridge requires SUPABASE_AUTH_URL and server-side publishable key configuration.");
  }
  const base = authUrl.replace(/\/+$/, "");
  return async (token) => {
    const response = await fetchImpl(`${base}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: publishableKey,
        authorization: `Bearer ${token}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Supabase Auth rejected the access token.");
    const user = await response.json();
    if (!user || typeof user.id !== "string" || !user.id ||
        typeof user.email !== "string" || !user.email.trim() ||
        !(user.email_confirmed_at || user.confirmed_at) ||
        user.is_anonymous === true) {
      throw new Error("Supabase Auth user is not a confirmed, permanent email identity.");
    }
    return {
      subject: user.id,
      email: user.email.trim().toLowerCase(),
      displayName: typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name.trim().slice(0, 160)
        : "",
    };
  };
}

export async function upsertVerifiedSupabaseIdentity(pool, identity) {
  if (!identity?.subject || !identity.email || !identity.email.includes("@")) {
    throw new Error("Verified identity claims are incomplete.");
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    const existing = await client.query(
      `select i.user_id, u.account_status, u.email_normalized
         from k53_app.auth_identities i
         join k53_app.users u on u.id = i.user_id
        where i.provider = $1 and i.provider_subject = $2
        for update of u`,
      [PROVIDER, identity.subject]
    );
    let userId;
    if (existing.rowCount) {
      const row = existing.rows[0];
      if (row.account_status !== "active" || row.email_normalized !== identity.email) {
        throw new Error("Linked Render account is inactive or email changed; support review required.");
      }
      userId = row.user_id;
    } else {
      const user = await client.query(
        `insert into k53_app.users (email_normalized, display_name)
         values ($1, $2)
         on conflict (email_normalized) do nothing
         returning id, account_status`,
        [identity.email, identity.displayName || ""]
      );
      if (user.rowCount) {
        userId = user.rows[0].id;
      } else {
        const match = await client.query(
          "select id, account_status from k53_app.users where email_normalized = $1 for update",
          [identity.email]
        );
        if (!match.rowCount || match.rows[0].account_status !== "active") {
          throw new Error("Existing Render account is inactive; support review required.");
        }
        userId = match.rows[0].id;
      }
      await client.query(
        `insert into k53_app.auth_identities (user_id, provider, provider_subject, email_verified)
         values ($1, $2, $3, true)`,
        [userId, PROVIDER, identity.subject]
      );
    }
    await client.query("commit");
    return userId;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export function createRenderQaAuthBridgeRouter(pool, {
  verifyToken = createSupabaseTokenVerifier({
    issuer: process.env.SUPABASE_AUTH_ISSUER,
    audience: process.env.SUPABASE_AUTH_AUDIENCE || "authenticated",
    jwksUrl: process.env.SUPABASE_AUTH_JWKS_URL,
  }),
  createRenderSession = createSession,
} = {}) {
  const router = express.Router();
  router.post("/bridge", async (req, res) => {
    const header = req.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "supabase_token_required" });
    }
    const token = header.slice(7).trim();
    if (!token || token.length > 8192) {
      return res.status(401).json({ error: "invalid_supabase_token" });
    }
    try {
      const identity = await verifyToken(token);
      const userId = await upsertVerifiedSupabaseIdentity(pool, identity);
      const session = await createRenderSession(pool, userId, { userAgent: req.get("user-agent") || "" });
      res.set("Cache-Control", "no-store");
      return res.status(200).json({
        accessToken: session.token,
        expiresAt: session.expiresAt,
        userId,
      });
    } catch {
      return res.status(401).json({ error: "identity_bridge_denied" });
    }
  });
  return router;
}
