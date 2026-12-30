import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

/**
 * Render QA user-owned test/question CRUD.
 * This first slice is strictly personal ownership, not school publishing,
 * assignments, scoring, or learner delivery.
 */
export function createRenderQaBuilderRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/tests", async (req, res) => {
    try {
      const result = await pool.query(
        `select t.id, t.title, t.status, t.created_at, t.completed_at,
                count(tq.question_id)::int as question_count
           from k53_app.builder_tests t
           left join k53_app.builder_test_questions tq on tq.test_id = t.id
          where t.created_by = $1
          group by t.id
          order by t.created_at desc, t.id`,
        [req.k53Actor.userId]
      );
      return res.json({ tests: result.rows });
    } catch {
      return res.status(503).json({ error: "builder_tests_unavailable" });
    }
  });

  router.post("/tests", async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title || title.length > 160) {
      return res.status(400).json({ error: "invalid_test_title" });
    }
    try {
      const result = await pool.query(
        `insert into k53_app.builder_tests (title, created_by)
         values ($1, $2) returning id, title, status, created_at`,
        [title, req.k53Actor.userId]
      );
      return res.status(201).json({ test: result.rows[0] });
    } catch {
      return res.status(503).json({ error: "builder_test_create_unavailable" });
    }
  });

  router.get("/questions", async (req, res) => {
    try {
      const result = await pool.query(
        `select q.id, q.prompt, q.image_path, q.created_at,
                coalesce(json_agg(json_build_object(
                  'id', o.id, 'key', o.option_key, 'text', o.option_text,
                  'order', o.display_order, 'correct', o.is_correct
                ) order by o.display_order) filter (where o.id is not null), '[]'::json) as options
           from k53_app.builder_questions q
           left join k53_app.builder_question_options o on o.question_id = q.id
          where q.created_by = $1
          group by q.id
          order by q.created_at desc, q.id`,
        [req.k53Actor.userId]
      );
      return res.json({ questions: result.rows });
    } catch {
      return res.status(503).json({ error: "builder_questions_unavailable" });
    }
  });

  router.post("/questions", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const options = req.body?.options;
    const imagePath = typeof req.body?.imagePath === "string" ? req.body.imagePath.trim() : null;
    if (!prompt || prompt.length > 8000 || !Array.isArray(options) ||
        options.length < 2 || options.length > 6 ||
        options.some(o => typeof o?.text !== "string" || !o.text.trim() || o.text.length > 1000) ||
        options.filter(o => o?.correct === true).length !== 1 ||
        (imagePath && (imagePath.length > 500 || imagePath.startsWith("/") || imagePath.includes("..") || /^https?:/i.test(imagePath)))) {
      return res.status(400).json({ error: "invalid_question_payload" });
    }

    const client = await pool.connect();
    try {
      await client.query("begin");
      const question = await client.query(
        `insert into k53_app.builder_questions (prompt, image_path, created_by)
         values ($1, $2, $3) returning id, prompt, image_path, created_at`,
        [prompt, imagePath || null, req.k53Actor.userId]
      );
      const savedOptions = [];
      for (let i = 0; i < options.length; i++) {
        const option = options[i];
        const saved = await client.query(
          `insert into k53_app.builder_question_options
             (question_id, option_key, option_text, display_order, is_correct)
           values ($1, $2, $3, $4, $5) returning id, option_key as key,
                  option_text as text, display_order as "order", is_correct as correct`,
          [question.rows[0].id, String.fromCharCode(65 + i), option.text.trim(), i + 1, option.correct === true]
        );
        savedOptions.push(saved.rows[0]);
      }
      await client.query("commit");
      return res.status(201).json({ question: { ...question.rows[0], options: savedOptions } });
    } catch {
      await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "builder_question_create_unavailable" });
    } finally {
      client.release();
    }
  });

  return router;
}
