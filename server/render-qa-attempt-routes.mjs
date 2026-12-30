import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const assignment = await client.query(
        `select a.id, a.school_id, a.test_id, a.release_id, r.title_snapshot as title
           from k53_app.learner_test_assignments a
           join k53_app.builder_test_releases r on r.id = a.release_id
          where a.id = $1 and a.learner_user_id = $2
            and a.status in ('assigned','started') and r.release_status in ('published','retired')
          for update of a`,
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
          `insert into k53_app.learner_test_attempts (assignment_id, school_id, test_id, learner_user_id, release_id, status)
           values ($1, $2, $3, $4, $5, 'in_progress')
           returning id, status, started_at, submitted_at`,
          [assignment.rows[0].id, assignment.rows[0].school_id, assignment.rows[0].test_id, req.k53Actor.userId, assignment.rows[0].release_id]);
        attempt = created.rows[0];
        await client.query(`update k53_app.learner_test_assignments set status = 'started', updated_at = now() where id = $1`, [assignment.rows[0].id]);
      }
      await client.query("commit");
      return res.status(200).json({ attempt, test: { id: assignment.rows[0].test_id, title: assignment.rows[0].title } });
    } catch { if (client) await client.query("rollback").catch(() => {}); return res.status(503).json({ error: "attempt_start_unavailable" }); }
    finally { client?.release(); }
  });

  router.get("/:attemptId/questions", async (req, res) => {
    if (!UUID.test(req.params.attemptId)) return res.status(400).json({ error: "invalid_attempt_id" });
    try {
      const attempt = await pool.query(
        `select a.id, a.test_id, a.release_id, a.status
           from k53_app.learner_test_attempts a
           join k53_app.learner_test_assignments x on x.id = a.assignment_id
          where a.id = $1 and a.learner_user_id = $2
            and x.learner_user_id = a.learner_user_id
            and x.school_id = a.school_id and x.test_id = a.test_id
            and x.release_id = a.release_id`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) return res.status(404).json({ error: "attempt_not_found" });
      if (attempt.rows[0].status !== "in_progress") {
        return res.status(409).json({ error: "attempt_closed" });
      }
      const questions = await pool.query(
        `select q.id, q.prompt_snapshot as prompt, q.image_object_key_snapshot as image_path, q.position as display_order,
                a.release_option_id as selected_option_id,
                coalesce(json_agg(json_build_object('id', o.id, 'text', o.option_text_snapshot)
                  order by o.position) filter (where o.id is not null), '[]'::json) as options
           from k53_app.builder_test_release_questions q
           left join k53_app.builder_test_release_options o on o.release_question_id = q.id
           left join k53_app.learner_test_answers a
             on a.attempt_id = $2 and a.release_question_id = q.id
          where q.release_id = $1
          group by q.id, q.prompt_snapshot, q.image_object_key_snapshot, q.position, a.release_option_id
          order by q.position`,
        [attempt.rows[0].release_id, attempt.rows[0].id]);
      return res.json({ status: attempt.rows[0].status, questions: questions.rows });
    } catch { return res.status(503).json({ error: "attempt_questions_unavailable" }); }
  });

  router.get("/:attemptId/answers", async (req, res) => {
    if (!UUID.test(req.params.attemptId)) return res.status(400).json({ error: "invalid_attempt_id" });
    try {
      const attempt = await pool.query(
        `select a.id, a.status
           from k53_app.learner_test_attempts a
           join k53_app.learner_test_assignments x on x.id = a.assignment_id
          where a.id = $1 and a.learner_user_id = $2
            and x.learner_user_id = a.learner_user_id
            and x.school_id = a.school_id and x.test_id = a.test_id
            and x.release_id = a.release_id`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) return res.status(404).json({ error: "attempt_not_found" });
      if (attempt.rows[0].status !== "in_progress") {
        return res.status(409).json({ error: "attempt_closed" });
      }
      const answers = await pool.query(
        `select release_question_id as question_id, release_option_id as option_id
           from k53_app.learner_test_answers
          where attempt_id = $1
          order by release_question_id`,
        [attempt.rows[0].id]);
      return res.json({ status: attempt.rows[0].status, answers: answers.rows });
    } catch { return res.status(503).json({ error: "attempt_answers_unavailable" }); }
  });

  router.put("/:attemptId/answers", async (req, res) => {
    if (!UUID.test(req.params.attemptId) || !Array.isArray(req.body?.answers) || req.body.answers.length > 70)
      return res.status(400).json({ error: "invalid_answers" });
    if (req.body.answers.length === 0) return res.status(400).json({ error: "answers_required" });
    const seenQuestions = new Set();
    for (const answer of req.body.answers) {
      if (typeof answer?.questionId !== "string" || typeof answer?.optionId !== "string" ||
          !UUID.test(answer.questionId) || !UUID.test(answer.optionId) ||
          seenQuestions.has(answer.questionId)) return res.status(400).json({ error: "invalid_or_duplicate_answer_item" });
      seenQuestions.add(answer.questionId);
    }
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const attempt = await client.query(
        `select a.id, a.test_id, a.school_id, a.assignment_id, a.release_id
           from k53_app.learner_test_attempts a
           join k53_app.learner_test_assignments x on x.id = a.assignment_id
          where a.id = $1 and a.learner_user_id = $2 and a.status = 'in_progress'
            and x.learner_user_id = a.learner_user_id
            and x.school_id = a.school_id and x.test_id = a.test_id
            and x.release_id = a.release_id
          for update of a`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_attempt_not_found" }); }
      const validAnswers = await client.query(
        `select input.question_id, input.option_id
           from unnest($2::uuid[], $3::uuid[]) as input(question_id, option_id)
           join k53_app.builder_test_release_questions q
             on q.id = input.question_id and q.release_id = $1
           join k53_app.builder_test_release_options o
             on o.id = input.option_id and o.release_question_id = q.id`,
        [attempt.rows[0].release_id, req.body.answers.map(a => a.questionId), req.body.answers.map(a => a.optionId)]);
      if (validAnswers.rowCount !== req.body.answers.length) {
        await client.query("rollback");
        return res.status(400).json({ error: "answer_not_in_test" });
      }
      for (const answer of req.body.answers) {
        await client.query(
          `insert into k53_app.learner_test_answers (attempt_id, release_question_id, release_option_id)
           values ($1, $2, $3)
           on conflict (attempt_id, release_question_id) where release_question_id is not null do update set release_option_id = excluded.release_option_id, updated_at = now()`,
          [attempt.rows[0].id, answer.questionId, answer.optionId]);
      }
      await client.query("commit");
      return res.json({ saved: req.body.answers.length });
    } catch { if (client) await client.query("rollback").catch(() => {}); return res.status(503).json({ error: "answers_save_unavailable" }); }
    finally { client?.release(); }
  });

  router.post("/:attemptId/submit", async (req, res) => {
    if (!UUID.test(req.params.attemptId)) return res.status(400).json({ error: "invalid_attempt_id" });
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const attempt = await client.query(
        `select a.id, a.test_id, a.school_id, a.assignment_id, a.release_id
           from k53_app.learner_test_attempts a
           join k53_app.learner_test_assignments x on x.id = a.assignment_id
          where a.id = $1 and a.learner_user_id = $2 and a.status = 'in_progress'
            and x.learner_user_id = a.learner_user_id
            and x.school_id = a.school_id and x.test_id = a.test_id
            and x.release_id = a.release_id
          for update of a`,
        [req.params.attemptId, req.k53Actor.userId]);
      if (!attempt.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "active_attempt_not_found" }); }
      const submitted = await client.query(
        `select attempt_id as id, 'submitted'::text as status, submitted_at,
                correct_count, total_count, score_percent, passed
           from k53_app.submit_learner_test_attempt($1)`,
        [attempt.rows[0].id]);
      if (!submitted.rowCount) { await client.query("rollback"); return res.status(409).json({ error: "attempt_submission_rejected" }); }
      await client.query(
        `update k53_app.learner_test_assignments set status = 'completed', updated_at = now() where id = (select assignment_id from k53_app.learner_test_attempts where id = $1)`,
        [attempt.rows[0].id]);
      await client.query(
        `insert into k53_app.audit_events (actor_user_id, school_id, event_type, target_type, target_id, metadata)
         values ($1, $2, 'learner.test.submitted', 'attempt', $3, $4::jsonb)`,
        [req.k53Actor.userId, attempt.rows[0].school_id, attempt.rows[0].id, JSON.stringify({ correct: submitted.rows[0].correct_count, total: submitted.rows[0].total_count, pct: submitted.rows[0].score_percent, passed: submitted.rows[0].passed })]);
      await client.query("commit");
      return res.json({ result: submitted.rows[0] });
    } catch (error) {
      if (client) await client.query("rollback").catch(() => {});
      if (error?.code === "23514") return res.status(409).json({ error: "attempt_submission_rejected" });
      return res.status(503).json({ error: "attempt_submit_unavailable" });
    }
    finally { client?.release(); }
  });

  router.get("/me/history", async (req, res) => {
    try {
      const result = await pool.query(
        `select a.id, a.test_id, r.title_snapshot as title, a.status, a.started_at, a.submitted_at,
                a.correct_count, a.total_count, a.score_percent, r.release_number, r.pass_mark_percent,
                (a.score_percent >= r.pass_mark_percent) as passed
           from k53_app.learner_test_attempts a
           join k53_app.builder_test_releases r on r.id = a.release_id
          where a.learner_user_id = $1
          order by a.started_at desc, a.id`,
        [req.k53Actor.userId]);
      return res.json({ history: result.rows });
    } catch { return res.status(503).json({ error: "attempt_history_unavailable" }); }
  });

  router.get("/me/results", async (req, res) => {
    try {
      const result = await pool.query(
        `select id, attempt_id, test_id, test_title_snapshot, release_number,
                correct_count, total_count, score_percent, pass_mark_percent,
                passed, submitted_at
           from k53_app.learner_test_attempt_results
          where learner_user_id = $1
          order by submitted_at desc
          limit 100`,
        [req.k53Actor.userId]);
      return res.json({ results: result.rows });
    } catch { return res.status(503).json({ error: "learner_results_unavailable" }); }
  });

  return router;
}
