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

  // Enroll an already verified Render-QA account by email. This is a safe
  // "add student" path; email invitations are kept disabled until delivery,
  // token acceptance, and expiry can be implemented end-to-end.
  router.post("/:schoolId/learners", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(email)) return res.status(400).json({ error: "invalid_learner_email" });
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const verified = await client.query(
        `select u.id, u.email_normalized, u.display_name
           from k53_app.users u
           join k53_app.auth_identities i on i.user_id = u.id
          where u.email_normalized = $1 and u.account_status = 'active'
            and i.email_verified = true
          order by i.created_at limit 1
          for share of u`,
        [email]);
      if (!verified.rowCount) {
        await client.query("rollback");
        return res.status(404).json({ error: "verified_account_not_found", message: "The student must sign in with a verified account before the school can add them." });
      }
      const inserted = await client.query(
        `insert into k53_app.school_memberships (school_id, user_id, role, status, invited_by, joined_at)
         values ($1, $2, 'learner', 'active', $3, now())
         on conflict (school_id, user_id) do update
           set role = 'learner', status = 'active', updated_at = now(), joined_at = coalesce(school_memberships.joined_at, now())
         where school_memberships.status in ('invited','removed')
         returning school_id, user_id, role, status`,
        [req.params.schoolId, verified.rows[0].id, req.k53Actor.userId]);
      if (!inserted.rowCount) {
        await client.query("rollback");
        return res.status(409).json({ error: "school_membership_already_active_or_incompatible" });
      }
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'school.learner.added', 'user', $3, $4::jsonb)`,
        [req.k53Actor.userId, req.params.schoolId, verified.rows[0].id, JSON.stringify({ email })]);
      await client.query("commit");
      return res.status(201).json({ learner: { ...verified.rows[0], ...inserted.rows[0] } });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "learner_add_unavailable" });
    } finally { client?.release(); }
  });

  router.post("/:schoolId/learners/:learnerId/assignments", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    const testId = req.body?.testId;
    if (typeof testId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(testId)) return res.status(400).json({ error: "invalid_test_id" });
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const learner = await client.query(
        `select id from k53_app.school_memberships
          where school_id = $1 and user_id = $2 and role = 'learner' and status = 'active'
          for share`,
        [req.params.schoolId, req.params.learnerId]);
      if (!learner.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_learner_not_found" }); }
      const test = await client.query(
        `select t.id, t.title, t.status, r.id as release_id, r.release_number
           from k53_app.builder_tests t
           join k53_app.builder_test_releases r on r.test_id = t.id and r.release_status = 'published'
          where t.id = $1 and t.school_id = $2 and t.status = 'completed'
            and exists (select 1 from k53_app.school_memberships manager
              where manager.school_id = t.school_id and manager.user_id = $3
                and manager.status = 'active' and manager.role = any(array['owner','admin','instructor']::text[]))
          for share of t, r`,
        [testId, req.params.schoolId, req.k53Actor.userId]);
      if (!test.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "published_test_not_found_or_not_owned" }); }
      const assignment = await client.query(
        `insert into k53_app.learner_test_assignments (school_id, learner_user_id, test_id, release_id, assigned_by, status)
         values ($1, $2, $3, $5, $4, 'assigned')
         on conflict (school_id, learner_user_id, test_id) do update
           set release_id = excluded.release_id, status = 'assigned', assigned_by = excluded.assigned_by, updated_at = now()
         where learner_test_assignments.status = 'assigned'
           and not exists (
             select 1 from k53_app.learner_test_attempts a
              where a.assignment_id = learner_test_assignments.id
           )
         returning id, school_id, learner_user_id, test_id, release_id, status`,
        [req.params.schoolId, req.params.learnerId, testId, req.k53Actor.userId, test.rows[0].release_id]);
      if (!assignment.rowCount) { await client.query("rollback"); return res.status(409).json({ error: "assignment_has_attempt_history" }); }
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'learner.test.assigned', 'assignment', $3, $4::jsonb)`,
        [req.k53Actor.userId, req.params.schoolId, assignment.rows[0].id, JSON.stringify({ learnerId: req.params.learnerId, testId, releaseId: test.rows[0].release_id, releaseNumber: test.rows[0].release_number })]);
      await client.query("commit");
      return res.status(201).json({ assignment: assignment.rows[0] });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "assignment_unavailable" });
    } finally { client?.release(); }
  });

  router.get("/:schoolId/assignments", requireSchoolRole(pool, ["owner", "admin", "instructor"]), async (req, res) => {
    try {
      const result = await pool.query(
        `select a.id, a.learner_user_id, u.display_name as learner_name,
                u.email_normalized as learner_email, a.test_id,
                r.title_snapshot as title, r.release_number, r.question_count,
                r.pass_mark_percent, a.status, a.assigned_at
           from k53_app.learner_test_assignments a
           join k53_app.users u on u.id = a.learner_user_id
           join k53_app.builder_test_releases r on r.id = a.release_id
          where a.school_id = $1 and a.status in ('assigned','started','submitted')
            and r.test_id = a.test_id
          order by a.assigned_at desc, u.email_normalized`,
        [req.params.schoolId]);
      return res.json({ assignments: result.rows });
    } catch { return res.status(503).json({ error: "school_assignments_unavailable" }); }
  });

  router.get("/me/assignments", async (req, res) => {
    try {
      const result = await pool.query(
        `select a.id, a.school_id, a.test_id, r.title_snapshot as title,
                a.status, a.assigned_at, a.release_id, r.release_number,
                r.question_count, r.pass_mark_percent
           from k53_app.learner_test_assignments a
           join k53_app.builder_test_releases r on r.id = a.release_id
          where a.learner_user_id = $1 and a.status in ('assigned','started')
            and r.release_status in ('published','retired')
            and r.test_id = a.test_id
          order by a.assigned_at desc`,
        [req.k53Actor.userId]);
      return res.json({ assignments: result.rows });
    } catch { return res.status(503).json({ error: "assignments_unavailable" }); }
  });

  return router;
}
