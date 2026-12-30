import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Learner attempt API for Render QA.
 * Returns prompt/options only; correctness fields are deliberately excluded.
 * Submission calculates score from database answer keys, never client claims.
 */
export function createRenderQaAttemptRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.post("/:assignmentId/start", async (req, res) => {
    if (!UUID.test(req.params.assignmentId)) return res.status(400).json({ error: "invalid_assignment_id" });
    const client = await pool.connect();
    try {
      await client.query("begin");
      const assignment = await client.query(
        `select a.id, a.school_id, a.test_id, t.title
           from k53_app.learner_test_assignments a
           join k53_app.builder_tests t on t.id = a.test_id
           join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.id = $1 and a.learner_user_id = $2
            and a.status in ('assigned','started') and t.status = 'completed'
            and s.status = 'active' and m.role = 'learner' and m.status = 'active'
            and u.account_status = 'active'
          for update of a
          for share of s, m, u`,
        [req.params.assignmentId, req.k53Actor.userId]);
      if (!assignment.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "assignment_not_found" }); }
      const prior = await client.query(
        `select id, status, started_at, submitted_at
           from k53_app.learner_test_attempts
          where assignment_id = $1 and learner_user_id = $2 and status = 'in_progress'
          order by started_at desc limit 1`,
        [assignment.rows[0].id, req.k53Actor.userId]);
      let attempt = prior.rows[0];
      if (!attempt) {
        const created = await client.query(
          `insert into k53_app.learner_test_attempts (assignment_id, school_id, test_id, learner_user_id, status)
           values ($1, $2, $3, $4, 'in_progress')
           returning id, status, started_at, submitted_at`,
          [assignment.rows[0].id, assignment.rows[0].school_id, assignment.rows[0].test_id, req.k53Actor.userId]);
        attempt = created.rows[0];
        await client.query(`update k53_app.learner_test_assignments set status = 'started', updated_at = now() where id = $1`, [assignment.rows[0].id]);
      }
      await client.query("commit");
      return res.status(200).json({ attempt, test: { id: assignment.rows[0].test_id, title: assignment.rows[0].title } });
    } catch { await client.query("rollback").catch(() => {}); return res.status(503).json({ error: "attempt_start_unavailable" }); }
    finally { client.release(); }
  });

  router.get("/:attemptId/questions", async (req, res) => {
    if (!UUID.test(req.params.attemptId)) return res.status(400).json({ error: "invalid_attempt_id" });
    try {
      const attempt = await pool.query(
        `select a.id, a.test_id, a.status from k53_app.learner_test_attempts a
           join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.id = $1 and a.learner_user_id = $2
            and s.status = 'active' and m.role = 'learner' and m.status = 'active'
            and u.account_status = 'active'`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) return res.status(404).json({ error: "attempt_not_found" });
      const questions = await pool.query(
        `select q.id, q.prompt, q.image_path, tq.display_order,
                coalesce(json_agg(json_build_object('id', o.id, 'text', o.option_text)
                  order by o.display_order) filter (where o.id is not null), '[]'::json) as options
           from k53_app.builder_test_questions tq
           join k53_app.builder_questions q on q.id = tq.question_id
           left join k53_app.builder_question_options o on o.question_id = q.id
          where tq.test_id = $1
          group by q.id, q.prompt, q.image_path, tq.display_order
          order by tq.display_order`,
        [attempt.rows[0].test_id]);
      return res.json({ status: attempt.rows[0].status, questions: questions.rows });
    } catch { return res.status(503).json({ error: "attempt_questions_unavailable" }); }
  });

  router.put("/:attemptId/answers", async (req, res) => {
    if (!UUID.test(req.params.attemptId) || !Array.isArray(req.body?.answers) || req.body.answers.length > 70)
      return res.status(400).json({ error: "invalid_answers" });
    const client = await pool.connect();
    try {
      await client.query("begin");
      const attempt = await client.query(
        `select a.id, a.test_id from k53_app.learner_test_attempts a
           join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.id = $1 and a.learner_user_id = $2 and a.status = 'in_progress'
            and s.status = 'active' and m.role = 'learner' and m.status = 'active'
            and u.account_status = 'active'
          for update of a`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_attempt_not_found" }); }
      for (const answer of req.body.answers) {
        if (!UUID.test(answer?.questionId) || !UUID.test(answer?.optionId)) { await client.query("rollback"); return res.status(400).json({ error: "invalid_answer_item" }); }
        const valid = await client.query(
          `select 1 from k53_app.builder_test_questions tq
           join k53_app.builder_question_options o on o.question_id = tq.question_id
          where tq.test_id = $1 and tq.question_id = $2 and o.id = $3`,
          [attempt.rows[0].test_id, answer.questionId, answer.optionId]);
        if (!valid.rowCount) { await client.query("rollback"); return res.status(400).json({ error: "answer_not_in_test" }); }
        await client.query(
          `insert into k53_app.learner_test_answers (attempt_id, question_id, selected_option_id)
           values ($1, $2, $3)
           on conflict (attempt_id, question_id) do update set selected_option_id = excluded.selected_option_id, updated_at = now()`,
          [attempt.rows[0].id, answer.questionId, answer.optionId]);
      }
      await client.query("commit");
      return res.json({ saved: req.body.answers.length });
    } catch { await client.query("rollback").catch(() => {}); return res.status(503).json({ error: "answers_save_unavailable" }); }
    finally { client.release(); }
  });

  router.post("/:attemptId/submit", async (req, res) => {
    if (!UUID.test(req.params.attemptId)) return res.status(400).json({ error: "invalid_attempt_id" });
    const client = await pool.connect();
    try {
      await client.query("begin");
      const attempt = await client.query(
        `select a.id, a.test_id, a.school_id from k53_app.learner_test_attempts a
           join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.id = $1 and a.learner_user_id = $2 and a.status = 'in_progress'
            and s.status = 'active' and m.role = 'learner' and m.status = 'active'
            and u.account_status = 'active'
          for update of a`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_attempt_not_found" }); }
      const score = await client.query(
        `select count(*) filter (where selected.id = correct.id)::int as correct_count,
                count(tq.question_id)::int as total_count
           from k53_app.builder_test_questions tq
           join k53_app.builder_question_options correct
             on correct.question_id = tq.question_id and correct.is_correct = true
           left join k53_app.learner_test_answers a
             on a.attempt_id = $1 and a.question_id = tq.question_id
           left join k53_app.builder_question_options selected
             on selected.id = a.selected_option_id and selected.question_id = tq.question_id
          where tq.test_id = $2`,
        [attempt.rows[0].id, attempt.rows[0].test_id]);
      const correct = score.rows[0].correct_count;
      const total = score.rows[0].total_count;
      if (!total || total > 70) { await client.query("rollback"); return res.status(409).json({ error: "test_question_count_invalid" }); }
      const pct = Math.round((correct / total) * 10000) / 100;
      const submitted = await client.query(
        `update k53_app.learner_test_attempts
            set status = 'submitted', submitted_at = now(), correct_count = $2, total_count = $3, score_percent = $4
          where id = $1 returning id, status, submitted_at, correct_count, total_count, score_percent`,
        [attempt.rows[0].id, correct, total, pct]);
      await client.query(
        `update k53_app.learner_test_assignments set status = 'completed', updated_at = now() where id = (select assignment_id from k53_app.learner_test_attempts where id = $1)`,
        [attempt.rows[0].id]);
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'learner.test.submitted', 'attempt', $3, $4::jsonb)`,
        [req.k53Actor.userId, attempt.rows[0].school_id, attempt.rows[0].id, JSON.stringify({ correct, total, pct })]);
      await client.query("commit");
      return res.json({ result: submitted.rows[0] });
    } catch { await client.query("rollback").catch(() => {}); return res.status(503).json({ error: "attempt_submit_unavailable" }); }
    finally { client.release(); }
  });

  router.get("/me/history", async (req, res) => {
    try {
      const result = await pool.query(
        `select a.id, a.test_id, t.title, a.status, a.started_at, a.submitted_at,
                a.correct_count, a.total_count, a.score_percent
           from k53_app.learner_test_attempts a
           join k53_app.builder_tests t on t.id = a.test_id
           join k53_app.schools s on s.id = a.school_id
           join k53_app.school_memberships m on m.school_id = a.school_id and m.user_id = a.learner_user_id
           join k53_app.users u on u.id = a.learner_user_id
          where a.learner_user_id = $1 and s.status = 'active'
            and m.role = 'learner' and m.status = 'active' and u.account_status = 'active'
          order by a.started_at desc`,
        [req.k53Actor.userId]);
      return res.json({ history: result.rows });
    } catch { return res.status(503).json({ error: "attempt_history_unavailable" }); }
  });

  return router;
}
