import express from "express";
import { createClient } from "@supabase/supabase-js";
import { createSession } from "./render-qa-session.mjs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

/**
 * QA-only Supabase identity exchange.
 * Supabase Auth validates the supplied access token remotely; this API never
 * trusts a client-provided user ID, email, role, or school claim.
 * Render DB receives only a mapped identity and a hashed opaque session.
 */
export function createRenderQaAuthRouter(pool, {
  supabaseUrl = process.env.SUPABASE_URL,
  supabaseAnonKey = process.env.SUPABASE_ANON_KEY,
} = {}) {
  const router = express.Router();

  router.post("/exchange", async (req, res) => {
    const authorization = req.headers.authorization;
    if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
      return res.status(401).json({ error: "supabase_token_required" });
    }
    const accessToken = authorization.slice(7).trim();
    if (!accessToken || accessToken.length > 8192) {
      return res.status(401).json({ error: "invalid_identity_token" });
    }
    if (!supabaseUrl || !supabaseAnonKey) {
      return res.status(503).json({ error: "identity_bridge_not_configured" });
    }

    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data, error } = await supabase.auth.getUser(accessToken);
      const identity = data?.user;
      if (error || !identity?.id || !identity.email || !identity.email_confirmed_at) {
        return res.status(401).json({ error: "verified_identity_required" });
      }
      const email = identity.email.trim().toLowerCase();
      if (!EMAIL.test(email)) return res.status(401).json({ error: "verified_identity_required" });

      let client;
      let localUserId;
      try {
        client = await pool.connect();
        await client.query("begin");
        const user = await client.query(
          `insert into k53_app.users (email_normalized, display_name, account_status)
           values ($1, $2, 'active')
           on conflict (email_normalized) do update
             set display_name = case when k53_app.users.display_name = '' then excluded.display_name else k53_app.users.display_name end,
                 updated_at = now()
           where k53_app.users.account_status = 'active'
           returning id`,
          [email, String(identity.user_metadata?.full_name || identity.user_metadata?.name || "").slice(0, 160)]
        );
        if (!user.rowCount) {
          await client.query("rollback");
          return res.status(403).json({ error: "account_unavailable" });
        }
        localUserId = user.rows[0].id;
        const mapped = await client.query(
          `insert into k53_app.auth_identities (user_id, provider, provider_subject, email_verified)
           values ($1, 'supabase', $2, true)
           on conflict (provider, provider_subject) do update
             set email_verified = true
           where k53_app.auth_identities.user_id = excluded.user_id
           returning user_id`,
          [localUserId, identity.id]
        );
        if (!mapped.rowCount || mapped.rows[0].user_id !== localUserId) {
          await client.query("rollback");
          return res.status(409).json({ error: "identity_mapping_conflict" });
        }
        await client.query("commit");
      } catch (error) {
        if (client) await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client?.release();
      }

      const session = await createSession(pool, localUserId, { userAgent: req.headers["user-agent"] || "" });
      return res.status(200).json({
        session: { token: session.token, expiresAt: session.expiresAt },
        user: { id: localUserId, email },
      });
    } catch {
      return res.status(503).json({ error: "identity_exchange_unavailable" });
    }
  });

  return router;
}
