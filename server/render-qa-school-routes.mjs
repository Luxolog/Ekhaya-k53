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
          where m.school_id = $1 and m.status in ('active','invited','suspended','removed')
          order by m.status, m.role, u.email_normalized`,
        [req.params.schoolId]);
      return res.json({ members: result.rows });
    } catch { return res.status(503).json({ error: "school_members_unavailable" }); }
  });

  router.post("/:schoolId/invitations", requireSchoolRole(pool, ["owner", "admin"]), async (_req, res) => {
    // Do not activate a membership from an unauthenticated email-only invite.
    // One-time token creation, delivery, verified acceptance and expiry handling
    // must be implemented before this endpoint can safely create invitations.
    return res.status(501).json({ error: "verified_invitation_flow_not_implemented" });
  });

  router.patch("/:schoolId/members/:userId", requireSchoolRole(pool, ["owner", "admin"]), async (req, res) => {
    const role = req.body?.role;
    const status = req.body?.status;
    if (role !== undefined && !["admin", "instructor", "learner"].includes(role)) return res.status(400).json({ error: "invalid_role" });
    if (status !== undefined && !["active", "suspended", "removed"].includes(status)) return res.status(400).json({ error: "invalid_membership_status" });
    if (role === undefined && status === undefined) return res.status(400).json({ error: "no_changes" });
    if (req.params.userId === req.k53Actor.userId && status !== undefined && status !== "active") {
      return res.status(409).json({ error: "cannot_suspend_or_remove_own_membership" });
    }
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      // Serialize membership administration and prevent a school from losing its
      // last active owner/admin through concurrent role or status changes.
      await client.query(
        `select id from k53_app.schools where id = $1 for update`,
        [req.params.schoolId]);
      const current = await client.query(
        `select role, status from k53_app.school_memberships
          where school_id = $1 and user_id = $2 for update`,
        [req.params.schoolId, req.params.userId]);
      if (!current.rowCount || current.rows[0].role === "owner") {
        await client.query("rollback");
        return res.status(404).json({ error: "membership_not_found_or_owner_protected" });
      }
      const result = await client.query(
        `update k53_app.school_memberships
            set role = coalesce($1, role), status = coalesce($2, status), updated_at = now()
          where school_id = $3 and user_id = $4
          returning school_id, user_id, role, status`,
        [role ?? null, status ?? null, req.params.schoolId, req.params.userId]);
      const leadership = await client.query(
        `select count(*)::int as active_admins
           from k53_app.school_memberships
          where school_id = $1 and status = 'active' and role = any(array['owner','admin']::text[])`,
        [req.params.schoolId]);
      if (leadership.rows[0].active_admins < 1) {
        await client.query("rollback");
        return res.status(409).json({ error: "school_requires_active_owner_or_admin" });
      }
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'school.membership.updated', 'user', $3, $4::jsonb)`,
        [req.k53Actor.userId, req.params.schoolId, req.params.userId, JSON.stringify({ role: role ?? null, status: status ?? null })]);
      await client.query("commit");
      return res.json({ membership: result.rows[0] });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "membership_update_unavailable" });
    } finally { client?.release(); }
  });

  router.get("/:schoolId/results", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    const learnerId = req.query.learnerId;
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    if (learnerId !== undefined && (typeof learnerId !== "string" || !/^[0-9a-f-]{36}$/i.test(learnerId))) {
      return res.status(400).json({ error: "invalid_learner_id" });
    }
    try {
      const result = await pool.query(
        `select r.id, r.attempt_id, r.learner_user_id, u.display_name as learner_name,
                r.test_id, r.test_title_snapshot, r.release_number, r.correct_count,
                r.total_count, r.score_percent, r.pass_mark_percent, r.passed,
                r.submitted_at
           from k53_app.learner_test_attempt_results r
           join k53_app.users u on u.id = r.learner_user_id
          where r.school_id = $1 and ($2::uuid is null or r.learner_user_id = $2)
          order by r.submitted_at desc
          limit $3`,
        [req.params.schoolId, learnerId ?? null, limit]);
      return res.json({ results: result.rows });
    } catch { return res.status(503).json({ error: "school_results_unavailable" }); }
  });

  return router;
}
