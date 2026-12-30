import express from "express";
import { requireRenderQaSession, requireSchoolRole } from "./render-qa-authz.mjs";

/**
 * School/learner management slice for Render QA.
 * School creation is restricted to verified platform operators; this router
 * does not provide a public self-service school creation or role escalation.
 * Membership changes are owner/admin controlled and audit logged.
 */
export function createRenderQaSchoolRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/", async (req, res) => {
    try {
      const result = await pool.query(
        `select s.id, s.name, s.status, m.role
           from k53_app.schools s
           join k53_app.school_memberships m on m.school_id = s.id
          where m.user_id = $1 and m.status = 'active' and s.status = 'active'
          order by s.name, s.id`,
        [req.k53Actor.userId]);
      return res.json({ schools: result.rows });
    } catch { return res.status(503).json({ error: "schools_unavailable" }); }
  });

  router.get("/:schoolId/members", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    try {
      const result = await pool.query(
        `select u.id, u.email_normalized as email, u.display_name,
                m.role, m.status, m.created_at
           from k53_app.school_memberships m
           join k53_app.users u on u.id = m.user_id
          where m.school_id = $1 and m.status in ('active','invited')
          order by m.role, u.email_normalized`,
        [req.params.schoolId]);
      return res.json({ members: result.rows });
    } catch { return res.status(503).json({ error: "school_members_unavailable" }); }
  });

  router.post("/:schoolId/invitations", requireSchoolRole(pool, ["owner", "admin"]), async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const role = req.body?.role;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !["admin", "instructor", "learner"].includes(role)) {
      return res.status(400).json({ error: "invalid_invitation" });
    }
    // Token generation/delivery and acceptance must be implemented with the verified identity provider.
    try {
      const existing = await pool.query(
        `select id from k53_app.users where email_normalized = $1 limit 1`, [email]);
      if (!existing.rowCount) return res.status(409).json({ error: "identity_not_onboarded", message: "Invitee must complete verified account onboarding first." });
      const userId = existing.rows[0].id;
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(
          `insert into k53_app.school_memberships (school_id, user_id, role, status, invited_by)
           values ($1, $2, $3, 'active', $4)
           on conflict (school_id, user_id) do update
             set role = excluded.role, status = 'active', updated_at = now()`,
          [req.params.schoolId, userId, role, req.k53Actor.userId]);
        await client.query(
          `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
           values ($1, $2, 'school.membership.granted', 'user', $3, $4::jsonb)`,
          [req.k53Actor.userId, req.params.schoolId, userId, JSON.stringify({ role, email })]);
        await client.query("commit");
        return res.status(201).json({ membership: { schoolId: req.params.schoolId, userId, email, role, status: "active" } });
      } catch {
        await client.query("rollback").catch(() => {});
        return res.status(503).json({ error: "membership_grant_unavailable" });
      } finally { client.release(); }
    } catch { return res.status(503).json({ error: "identity_lookup_unavailable" }); }
  });

  router.patch("/:schoolId/members/:userId", requireSchoolRole(pool, ["owner", "admin"]), async (req, res) => {
    const role = req.body?.role;
    const status = req.body?.status;
    if (role !== undefined && !["admin", "instructor", "learner"].includes(role)) return res.status(400).json({ error: "invalid_role" });
    if (status !== undefined && !["active", "suspended", "removed"].includes(status)) return res.status(400).json({ error: "invalid_membership_status" });
    if (role === undefined && status === undefined) return res.status(400).json({ error: "no_changes" });
    try {
      const result = await pool.query(
        `update k53_app.school_memberships
            set role = coalesce($1, role), status = coalesce($2, status), updated_at = now()
          where school_id = $3 and user_id = $4
            and not (role = 'owner' and $5 <> 'owner')
          returning school_id, user_id, role, status`,
        [role ?? null, status ?? null, req.params.schoolId, req.params.userId, req.k53SchoolMembership.role]);
      if (!result.rowCount) return res.status(404).json({ error: "membership_not_found_or_owner_protected" });
      await pool.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'school.membership.updated', 'user', $3, $4::jsonb)`,
        [req.k53Actor.userId, req.params.schoolId, req.params.userId, JSON.stringify({ role: role ?? null, status: status ?? null })]);
      return res.json({ membership: result.rows[0] });
    } catch { return res.status(503).json({ error: "membership_update_unavailable" }); }
  });

  return router;
}
