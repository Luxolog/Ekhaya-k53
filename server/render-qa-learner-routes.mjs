import express from "express";
import { requireRenderQaSession, requireSchoolRole } from "./render-qa-authz.mjs";

/** QA-only learner enrollment and test assignment endpoints. */
export function createRenderQaLearnerRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/:schoolId/learners", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    try {
      const result = await pool.query(
        `select u.id, u.email_normalized as email, u.display_name, m.status
           from k53_app.school_memberships m
           join k53_app.users u on u.id = m.user_id
          where m.school_id = $1 and m.role = 'learner' and m.status = 'active'
          order by u.display_name nulls last, u.email_normalized`,
        [req.params.schoolId]);
      return res.json({ learners: result.rows });
    } catch { return res.status(503).json({ error: "learners_unavailable" }); }
  });

  router.post("/:schoolId/learners/:learnerId/assignments", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    const testId = req.body?.testId;
    if (typeof testId !== "string" || !/^[0-9a-f-]{36}$/i.test(testId)) return res.status(400).json({ error: "invalid_test_id" });
    const client = await pool.connect();
    try {
      await client.query("begin");
      const learner = await client.query(
        `select m.id from k53_app.school_memberships m
           join k53_app.schools s on s.id = m.school_id
           join k53_app.users u on u.id = m.user_id
          where m.school_id = $1 and m.user_id = $2 and m.role = 'learner' and m.status = 'active'
            and s.status = 'active' and u.account_status = 'active'
          for share of m, s, u`,
        [req.params.schoolId, req.params.learnerId]);
      if (!learner.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_learner_not_found" }); }
      const test = await client.query(
        `select id, title, status from k53_app.builder_tests
          where id = $1 and created_by = $2 and status = 'completed'
          for share`,
        [testId, req.k53Actor.userId]);
      if (!test.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "published_test_not_found_or_not_owned" }); }
      const assignment = await client.query(
        `insert into k53_app.learner_test_assignments (school_id, learner_user_id, test_id, assigned_by, status)
         values ($1, $2, $3, $4, 'assigned')
         on conflict (school_id, learner_user_id, test_id) do nothing
         returning id, school_id, learner_user_id, test_id, status`,
        [req.params.schoolId, req.params.learnerId, testId, req.k53Actor.userId]);
      if (!assignment.rowCount) {
        const existing = await client.query(
          `select id, school_id, learner_user_id, test_id, status
             from k53_app.learner_test_assignments
            where school_id = $1 and learner_user_id = $2 and test_id = $3
            for share`,
          [req.params.schoolId, req.params.learnerId, testId]);
        if (!existing.rowCount) throw new Error("assignment_conflict_not_found");
        await client.query("commit");
        return res.status(200).json({ assignment: existing.rows[0], alreadyAssigned: true });
      }
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'learner.test.assigned', 'assignment', $3, $4::jsonb)`,
        [req.k53Actor.userId, req.params.schoolId, assignment.rows[0].id, JSON.stringify({ learnerId: req.params.learnerId, testId })]);
      await client.query("commit");
      return res.status(201).json({ assignment: assignment.rows[0], alreadyAssigned: false });
    } catch {
      await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "assignment_unavailable" });
    } finally { client.release(); }
  });

  router.get("/me/assignments", async (req, res) => {
    try {
      const result = await pool.query(
        `select a.id, a.school_id, a.test_id, t.title, a.status, a.assigned_at
           from k53_app.learner_test_assignments a
           join k53_app.builder_tests t on t.id = a.test_id
          join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.learner_user_id = $1 and a.status in ('assigned','started') and t.status = 'completed'
            and s.status = 'active' and m.role = 'learner' and m.status = 'active'
            and u.account_status = 'active'
          order by a.assigned_at desc`,
        [req.k53Actor.userId]);
      return res.json({ assignments: result.rows });
    } catch { return res.status(503).json({ error: "assignments_unavailable" }); }
  });

  return router;
}
