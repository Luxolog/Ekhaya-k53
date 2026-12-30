import express from "express";
import { jwtVerify, createRemoteJWKSet } from "jose";
import { createSession } from "./render-qa-session.mjs";

const PROVIDER = "supabase";

export function createSupabaseTokenVerifier({
  issuer,
  audience = "authenticated",
  jwksUrl,
  fetchImpl,
} = {}) {
  if (!issuer || !audience || !jwksUrl) {
    throw new Error("Supabase JWT bridge requires configured issuer, audience and JWKS URL.");
  }
  const jwks = createRemoteJWKSet(new URL(jwksUrl), fetchImpl ? { fetcher: fetchImpl } : undefined);
  return async (token) => {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience,
      algorithms: ["ES256", "RS256"],
    });
    if (payload.role !== "authenticated" ||
        payload.email_confirmed_at == null && payload.email_verified !== true ||
        typeof payload.sub !== "string" || !payload.sub ||
        typeof payload.email !== "string" || !payload.email.trim()) {
      throw new Error("Supabase identity token is not a verified user token.");
    }
    return {
      subject: payload.sub,
      email: payload.email.trim().toLowerCase(),
      displayName: typeof payload.user_metadata?.full_name === "string"
        ? payload.user_metadata.full_name.trim().slice(0, 160)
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
