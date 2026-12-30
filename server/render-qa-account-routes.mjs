import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";
import { bearerTokenFromRequest, revokeSession } from "./render-qa-session.mjs";

/**
 * Minimal authenticated account endpoints for Render QA.
 * No signup/login or role-changing endpoints until identity is verified.
 */
export function createRenderQaAccountRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/me", async (req, res) => {
    try {
      const result = await pool.query(
        `select id, email_normalized as email, display_name, account_status, created_at
           from k53_app.users where id = $1 limit 1`,
        [req.k53Actor.userId]
      );
      if (!result.rowCount || result.rows[0].account_status !== "active") {
        return res.status(401).json({ error: "account_unavailable" });
      }
      return res.json({ user: result.rows[0] });
    } catch {
      return res.status(503).json({ error: "account_service_unavailable" });
    }
  });

  router.get("/schools", async (req, res) => {
    try {
      const result = await pool.query(
        `select s.id, s.name, s.status, m.role, m.status as membership_status
           from k53_app.school_memberships m
           join k53_app.schools s on s.id = m.school_id
           join k53_app.users u on u.id = m.user_id
          where m.user_id = $1 and m.status = 'active'
            and s.status = 'active' and u.account_status = 'active'
          order by s.name asc, s.id asc`,
        [req.k53Actor.userId]
      );
      return res.json({ schools: result.rows });
    } catch {
      return res.status(503).json({ error: "school_list_unavailable" });
    }
  });

  router.post("/logout", async (req, res) => {
    try {
      const token = bearerTokenFromRequest(req);
      const revoked = await revokeSession(pool, token);
      if (!revoked) return res.status(401).json({ error: "session_unavailable" });
      return res.json({ success: true });
    } catch {
      return res.status(503).json({ error: "logout_unavailable" });
    }
  });

  return router;
}
