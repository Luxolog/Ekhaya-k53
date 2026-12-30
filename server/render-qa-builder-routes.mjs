import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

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
          where ((t.created_by = $1 and t.school_id is null) or (t.school_id = $2 and exists (
                  select 1 from k53_app.school_memberships m
                   where m.school_id = t.school_id and m.user_id = $1 and m.status = 'active'
                    and m.role = any(array['owner','admin','instructor']::text[])
                ))) group by t.id
          order by t.created_at desc, t.id`,
        [req.k53Actor.userId, typeof req.query.schoolId === "string" ? req.query.schoolId : null]);
      return res.json({ tests: result.rows });
    } catch { return res.status(503).json({ error: "builder_tests_unavailable" }); }
  });

  router.post("/tests", async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const schoolId = typeof req.body?.schoolId === "string" ? req.body.schoolId : null;
    if (!title || title.length > 160) return res.status(400).json({ error: "invalid_test_title" });
    try {
      const result = schoolId
        ? await pool.query(
          `insert into k53_app.builder_tests (title, created_by, school_id, content_scope)
           select $1, $2, s.id, 'school_owned' from k53_app.schools s
            where s.id = $3 and s.status = 'active' and exists (
              select 1 from k53_app.school_memberships m
               where m.school_id = s.id and m.user_id = $2 and m.status = 'active'
                 and m.role = any(array['owner','admin','instructor']::text[])
            ) returning id, title, status, created_at, school_id, content_scope`,
          [title, req.k53Actor.userId, schoolId])
        : await pool.query(
          `insert into k53_app.builder_tests (title, created_by)
           values ($1, $2) returning id, title, status, created_at`,
          [title, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(403).json({ error: "school_content_edit_denied" });
      return res.status(201).json({ test: result.rows[0] });
    } catch { return res.status(503).json({ error: "builder_test_create_unavailable" }); }
  });

  router.patch("/tests/:testId", async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title || title.length > 160) return res.status(400).json({ error: "invalid_test_title" });
    try {
      const result = await pool.query(
        `update k53_app.builder_tests set title = $1
          where id = $2 and status = 'draft'
            and ((school_id is null and created_by = $3) or (school_id is not null and exists (
              select 1 from k53_app.school_memberships m
               where m.school_id = builder_tests.school_id and m.user_id = $3
                 and m.status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
            )))
          returning id, title, status, created_at`,
        [title, req.params.testId, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(404).json({ error: "draft_test_not_found" });
      return res.json({ test: result.rows[0] });
    } catch { return res.status(503).json({ error: "builder_test_update_unavailable" }); }
  });

  router.delete("/tests/:testId", async (req, res) => {
    try {
      const result = await pool.query(
        `delete from k53_app.builder_tests
          where id = $1 and status = 'draft'
            and (school_id is null or exists (
              select 1 from k53_app.school_memberships m
               where m.school_id = builder_tests.school_id and m.user_id = $2
                 and m.status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
            )) returning id`,
        [req.params.testId, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(404).json({ error: "draft_test_not_found" });
      return res.json({ deleted: true, testId: result.rows[0].id });
    } catch { return res.status(503).json({ error: "builder_test_delete_unavailable" }); }
  });

  router.get("/questions", async (req, res) => {
    try {
      const result = await pool.query(
        `select q.id, q.prompt, q.image_path, q.created_at,
                coalesce(json_agg(json_build_object(
                  'id', o.id, 'key', o.option_key, 'text', o.option_text,
                  'order', o.display_order, 'correct', case when (q.created_by = $1 and (q.school_id is null or exists (select 1 from k53_app.school_memberships own_staff where own_staff.school_id = q.school_id and own_staff.user_id = $1 and own_staff.status = 'active' and own_staff.role = any(array['owner','admin','instructor']::text[])))) or exists (select 1 from k53_app.school_memberships staff where staff.school_id = q.school_id and staff.user_id = $1 and staff.status = 'active' and staff.role = any(array['owner','admin','instructor']::text[])) then o.is_correct else false end
                ) order by o.display_order) filter (where o.id is not null), '[]'::json) as options
           from k53_app.builder_questions q
           left join k53_app.builder_question_options o on o.question_id = q.id
          where ((q.created_by = $1 and (q.school_id is null or exists (select 1 from k53_app.school_memberships own_staff where own_staff.school_id = q.school_id and own_staff.user_id = $1 and own_staff.status = 'active' and own_staff.role = any(array['owner','admin','instructor']::text[])))) or (q.content_scope = 'platform_shared' and q.moderation_status = 'approved')
             or (q.school_id = $2 and q.content_scope = 'school_owned' and exists (
               select 1 from k53_app.school_memberships m
                where m.school_id = q.school_id and m.user_id = $1 and m.status = 'active'
                  and m.role = any(array['owner','admin','instructor']::text[])
             ))) group by q.id
          order by q.created_at desc, q.id`,
        [req.k53Actor.userId, typeof req.query.schoolId === "string" ? req.query.schoolId : null]);
      return res.json({ questions: result.rows });
    } catch { return res.status(503).json({ error: "builder_questions_unavailable" }); }
  });

  router.post("/questions", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const options = req.body?.options;
    const schoolId = typeof req.body?.schoolId === "string" ? req.body.schoolId : null;
    const categoryId = typeof req.body?.categoryId === "string" ? req.body.categoryId : null;
    const imagePath = typeof req.body?.imagePath === "string" ? req.body.imagePath.trim() : null;
    if (!prompt || prompt.length > 8000 || !Array.isArray(options) ||
        options.length < 2 || options.length > 6 ||
        options.some(o => typeof o?.text !== "string" || !o.text.trim() || o.text.length > 1000) ||
        options.filter(o => o?.correct === true).length !== 1 ||
        (imagePath && (imagePath.length > 500 || imagePath.startsWith("/") || imagePath.includes("..") || /^https?:/i.test(imagePath)))) {
      return res.status(400).json({ error: "invalid_question_payload" });
    }
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const question = schoolId
        ? await client.query(
          `insert into k53_app.builder_questions
             (prompt, image_path, created_by, school_id, content_scope, category_id)
           select $1, $2, $3, s.id, 'school_owned', c.id
             from k53_app.schools s
             left join k53_app.question_categories c on c.id = $5
               and c.school_id = s.id and c.content_scope = 'school_owned' and c.status = 'active'
           where s.id = $4 and s.status = 'active'
             and ($5::uuid is null or c.id is not null)
             and exists (select 1 from k53_app.school_memberships m
               where m.school_id = s.id and m.user_id = $3 and m.status = 'active'
                 and m.role = any(array['owner','admin','instructor']::text[]))
           returning id, prompt, image_path, created_at, school_id, content_scope, category_id`,
          [prompt, imagePath || null, req.k53Actor.userId, schoolId, categoryId])
        : categoryId
          ? await client.query(
            `insert into k53_app.builder_questions (prompt, image_path, created_by, category_id)
             select $1, $2, $3, c.id from k53_app.question_categories c
              where c.id = $4 and c.content_scope = 'platform_shared' and c.school_id is null and c.status = 'active'
             returning id, prompt, image_path, created_at, category_id`,
            [prompt, imagePath || null, req.k53Actor.userId, categoryId])
          : await client.query(
            `insert into k53_app.builder_questions (prompt, image_path, created_by)
             values ($1, $2, $3) returning id, prompt, image_path, created_at`,
            [prompt, imagePath || null, req.k53Actor.userId]);
      if (!question.rowCount) {
        await client.query("rollback");
        return res.status(403).json({ error: "school_or_category_access_denied" });
      }
      const savedOptions = [];
      for (let i = 0; i < options.length; i++) {
        const option = options[i];
        const saved = await client.query(
          `insert into k53_app.builder_question_options
             (question_id, option_key, option_text, display_order, is_correct)
           values ($1, $2, $3, $4, $5) returning id, option_key as key,
                  option_text as text, display_order as "order", is_correct as correct`,
          [question.rows[0].id, String.fromCharCode(65 + i), option.text.trim(), i + 1, option.correct === true]);
        savedOptions.push(saved.rows[0]);
      }
      await client.query("commit");
      return res.status(201).json({ question: { ...question.rows[0], options: savedOptions } });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "builder_question_create_unavailable" });
    } finally { client?.release(); }
  });

  router.patch("/questions/:questionId", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const options = req.body?.options;
    const imagePath = typeof req.body?.imagePath === "string" ? req.body.imagePath.trim() : null;
    const categoryId = typeof req.body?.categoryId === "string" ? req.body.categoryId : null;
    if (!prompt || prompt.length > 8000 || !Array.isArray(options) ||
        options.length < 2 || options.length > 6 ||
        options.some(o => typeof o?.text !== "string" || !o.text.trim() || o.text.length > 1000) ||
        options.filter(o => o?.correct === true).length !== 1 ||
        (imagePath && (imagePath.length > 500 || imagePath.startsWith("/") || imagePath.includes("..") || /^https?:/i.test(imagePath)))) {
      return res.status(400).json({ error: "invalid_question_payload" });
    }
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const existing = await client.query(
        `select id, school_id, content_scope from k53_app.builder_questions where id = $1
           and ((school_id is null and created_by = $2) or (school_id is not null and exists (
             select 1 from k53_app.school_memberships m
              where m.school_id = builder_questions.school_id and m.user_id = $2
                and m.status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
           ))) for update`,
        [req.params.questionId, req.k53Actor.userId]);
      if (!existing.rowCount) {
        await client.query("rollback");
        return res.status(404).json({ error: "question_not_found" });
      }
      const publishedUse = await client.query(
        `select 1 from k53_app.builder_test_questions tq
          join k53_app.builder_tests t on t.id = tq.test_id
         where tq.question_id = $1 and t.status = 'completed' limit 1`,
        [req.params.questionId]);
      if (publishedUse.rowCount) {
        await client.query("rollback");
        return res.status(409).json({ error: "question_locked_by_completed_test" });
      }
      if (categoryId) {
        const category = await client.query(
          `select c.id from k53_app.question_categories c
             where c.id = $1 and c.status = 'active'
               and (( $2::uuid is not null and c.school_id = $2 and c.content_scope = 'school_owned')
                 or ($2::uuid is null and c.school_id is null and c.content_scope = 'platform_shared'))`,
          [categoryId, existing.rows[0].school_id]);
        if (!category.rowCount) {
          await client.query("rollback");
          return res.status(403).json({ error: "question_category_scope_denied" });
        }
      }
      await client.query(
        `update k53_app.builder_questions set prompt = $1, image_path = coalesce($2, image_path), category_id = $3 where id = $4`,
        [prompt, imagePath || null, categoryId, req.params.questionId]);
      await client.query(`delete from k53_app.builder_question_options where question_id = $1`, [req.params.questionId]);
      const savedOptions = [];
      for (let i = 0; i < options.length; i++) {
        const option = options[i];
        const saved = await client.query(
          `insert into k53_app.builder_question_options
             (question_id, option_key, option_text, display_order, is_correct)
           values ($1, $2, $3, $4, $5) returning id, option_key as key,
                  option_text as text, display_order as "order", is_correct as correct`,
          [req.params.questionId, String.fromCharCode(65 + i), option.text.trim(), i + 1, option.correct === true]);
        savedOptions.push(saved.rows[0]);
      }
      await client.query("commit");
      return res.json({ question: { id: req.params.questionId, prompt, image_path: imagePath || null, options: savedOptions } });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "builder_question_update_unavailable" });
    } finally { client?.release(); }
  });

  router.delete("/questions/:questionId", async (req, res) => {
    try {
      const result = await pool.query(
        `delete from k53_app.builder_questions
          where id = $1
            and ((school_id is null and created_by = $2) or (school_id is not null and exists (
              select 1 from k53_app.school_memberships m
               where m.school_id = builder_questions.school_id and m.user_id = $2
                 and m.status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
            ))) returning id`,
        [req.params.questionId, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(404).json({ error: "question_not_found_or_in_use" });
      return res.json({ deleted: true, questionId: result.rows[0].id });
    } catch { return res.status(409).json({ error: "question_in_use_or_delete_failed" }); }
  });

  router.post("/tests/:testId/questions", async (req, res) => {
    const questionId = typeof req.body?.questionId === "string" ? req.body.questionId : "";
    const displayOrder = Number(req.body?.displayOrder);
    if (!questionId || !Number.isInteger(displayOrder) || displayOrder < 1 || displayOrder > 70) {
      return res.status(400).json({ error: "invalid_test_question_link" });
    }
    try {
      const result = await pool.query(
        `insert into k53_app.builder_test_questions (test_id, question_id, display_order)
         select t.id, q.id, $3
           from k53_app.builder_tests t
           join k53_app.builder_questions q on q.id = $2
             and (q.created_by = t.created_by or q.content_scope = 'platform_shared'
               or (q.content_scope = 'school_owned' and q.school_id = t.school_id))
          where t.id = $1 and t.status = 'draft'
            and (t.created_by = $4 or (t.school_id is not null and exists (
              select 1 from k53_app.school_memberships staff
               where staff.school_id = t.school_id and staff.user_id = $4
                 and staff.status = 'active' and staff.role = any(array['owner','admin','instructor']::text[])
            )))
            and (t.content_scope = 'platform_shared' and q.content_scope = 'platform_shared'
              or t.content_scope = 'school_owned' and
                (q.content_scope = 'platform_shared' or q.school_id = t.school_id))
         returning test_id, question_id, display_order`,
        [req.params.testId, questionId, displayOrder, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(404).json({ error: "draft_test_or_owned_question_not_found" });
      return res.status(201).json({ link: result.rows[0] });
    } catch { return res.status(409).json({ error: "question_already_linked_or_order_conflict" }); }
  });

  router.delete("/tests/:testId/questions/:questionId", async (req, res) => {
    try {
      const result = await pool.query(
        `delete from k53_app.builder_test_questions tq
          using k53_app.builder_tests t
          where tq.test_id = t.id and tq.test_id = $1 and tq.question_id = $2
            and t.status = 'draft'
            and (t.created_by = $3 or (t.school_id is not null and exists (
              select 1 from k53_app.school_memberships staff
               where staff.school_id = t.school_id and staff.user_id = $3
                 and staff.status = 'active' and staff.role = any(array['owner','admin','instructor']::text[])
            )))
          returning tq.question_id`,
        [req.params.testId, req.params.questionId, req.k53Actor.userId]);
      if (!result.rowCount) return res.status(404).json({ error: "test_question_link_not_found" });
      return res.json({ removed: true, questionId: result.rows[0].question_id });
    } catch { return res.status(503).json({ error: "test_question_remove_unavailable" }); }
  });

  router.get("/tests/:testId/preview", async (req, res) => {
    try {
      const result = await pool.query(
        `select t.id, t.title, t.status, tq.display_order,
                q.id as question_id, q.prompt, q.image_path,
                json_agg(json_build_object('key', o.option_key, 'text', o.option_text, 'order', o.display_order)
                  order by o.display_order) as options
           from k53_app.builder_tests t
           join k53_app.builder_test_questions tq on tq.test_id = t.id
           join k53_app.builder_questions q on q.id = tq.question_id
           join k53_app.builder_question_options o on o.question_id = q.id
          where t.id = $1 and (t.created_by = $2 or (t.school_id is not null and exists (
            select 1 from k53_app.school_memberships m
             where m.school_id = t.school_id and m.user_id = $2
               and m.status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
          )))
          group by t.id, tq.display_order, q.id
          order by tq.display_order`,
        [req.params.testId, req.k53Actor.userId]);
      if (!result.rowCount) {
        const owned = await pool.query(`select id, title, status from k53_app.builder_tests where id = $1 and created_by = $2 and school_id is null`, [req.params.testId, req.k53Actor.userId]);
        if (!owned.rowCount) return res.status(404).json({ error: "test_not_found" });
        return res.json({ test: owned.rows[0], questions: [] });
      }
      return res.json({ test: { id: result.rows[0].id, title: result.rows[0].title, status: result.rows[0].status }, questions: result.rows });
    } catch { return res.status(503).json({ error: "test_preview_unavailable" }); }
  });

  router.post("/tests/:testId/publish", async (req, res) => {
    let client;
    try {
      client = await pool.connect();
      await client.query("begin");
      const test = await client.query(
        `select id, title, status, school_id, content_scope from k53_app.builder_tests
          where id = $1 and (created_by = $2 or (school_id is not null and exists (
            select 1 from k53_app.school_memberships m
              where m.school_id = builder_tests.school_id and m.user_id = $2 and m.status = 'active'
                and m.role = any(array['owner','admin','instructor']::text[]))))
          for update`,
        [req.params.testId, req.k53Actor.userId]);
      if (!test.rowCount) { await client.query("rollback"); return res.status(404).json({ error: "test_not_found" }); }
      if (test.rows[0].status !== "draft") { await client.query("rollback"); return res.status(409).json({ error: "test_not_draft" }); }
      await client.query(
        `select q.id from k53_app.builder_test_questions tq
          join k53_app.builder_questions q on q.id = tq.question_id
         where tq.test_id = $1 order by q.id for update of q`,
        [req.params.testId]);
      await client.query(
        `select o.id from k53_app.builder_test_questions tq
          join k53_app.builder_question_options o on o.question_id = tq.question_id
         where tq.test_id = $1 order by o.id for update of o`,
        [req.params.testId]);
      const validation = await client.query(
        `select count(*)::int as question_count,
                count(distinct tq.display_order)::int as distinct_order,
                count(*) filter (where coalesce(option_stats.option_count, 0) < 2 or coalesce(option_stats.correct_count, 0) <> 1)::int as invalid_questions
           from k53_app.builder_test_questions tq
           left join (select question_id, count(*)::int as option_count,
                             count(*) filter (where is_correct)::int as correct_count
                        from k53_app.builder_question_options group by question_id) option_stats
             on option_stats.question_id = tq.question_id
          where tq.test_id = $1`,
        [req.params.testId]);
      const schoolScope = test.rows[0].school_id;
      const invalidCategories = await client.query(
        `select 1 from k53_app.builder_test_questions tq
           join k53_app.builder_questions q on q.id = tq.question_id
           left join k53_app.question_categories c on c.id = q.category_id
          where tq.test_id = $1 and q.category_id is not null
            and (c.id is null or c.status <> 'active'
              or c.content_scope <> q.content_scope or c.school_id is distinct from q.school_id)
          limit 1`,
        [req.params.testId]);
      const v = validation.rows[0];
      if (v.question_count < 1 || v.question_count > 70 || v.distinct_order !== v.question_count || v.invalid_questions > 0 || invalidCategories.rowCount > 0) {
        await client.query("rollback");
        return res.status(400).json({ error: "test_validation_failed", validation: v });
      }
      const prior = await client.query(
        `select coalesce(max(release_number), 0)::int as latest
           from k53_app.builder_test_releases where test_id = $1`,
        [req.params.testId]);
      const releaseQuestions = await client.query(
        `select q.id, q.prompt, q.image_path, tq.display_order
           from k53_app.builder_test_questions tq
           join k53_app.builder_questions q on q.id = tq.question_id
          where tq.test_id = $1 order by tq.display_order`,
        [req.params.testId]);
      if (releaseQuestions.rowCount !== v.question_count) {
        await client.query("rollback");
        return res.status(400).json({ error: "test_release_snapshot_incomplete" });
      }
      const releaseNumber = prior.rows[0].latest + 1;
      if (prior.rows[0].latest > 0) {
        await client.query(
          `update k53_app.builder_test_releases set release_status = 'retired', retired_at = now()
            where test_id = $1 and release_status = 'published'`, [req.params.testId]);
      }
      const passMark = req.body?.passMarkPercent === undefined ? 80 : Number(req.body.passMarkPercent);
      if (!Number.isFinite(passMark) || passMark < 0 || passMark > 100) {
        await client.query("rollback");
        return res.status(400).json({ error: "invalid_pass_mark" });
      }
      const release = await client.query(
        `insert into k53_app.builder_test_releases
           (test_id, release_number, release_status, title_snapshot, question_count, pass_mark_percent, created_by)
         values ($1, $2, 'published', $3, $4, $5, $6)
         returning id, test_id, release_number, release_status, title_snapshot, question_count, pass_mark_percent, published_at`,
        [req.params.testId, releaseNumber, test.rows[0].title, v.question_count, passMark, req.k53Actor.userId]);
      const releaseQuestionIds = new Map();
      for (const q of releaseQuestions.rows) {
        const rq = await client.query(
          `insert into k53_app.builder_test_release_questions
             (release_id, source_question_id, position, prompt_snapshot, image_object_key_snapshot)
           values ($1, $2, $3, $4, $5) returning id`,
          [release.rows[0].id, q.id, q.display_order, q.prompt, q.image_path]);
        releaseQuestionIds.set(q.id, rq.rows[0].id);
        const options = await client.query(
          `select option_text, display_order, is_correct
             from k53_app.builder_question_options where question_id = $1 order by display_order`,
          [q.id]);
        for (const option of options.rows) {
          await client.query(
            `insert into k53_app.builder_test_release_options
               (release_question_id, position, option_text_snapshot, is_correct)
             values ($1, $2, $3, $4)`,
            [rq.rows[0].id, option.display_order, option.option_text, option.is_correct]);
        }
      }
      const completed = await client.query(
        `update k53_app.builder_tests set status = 'completed', completed_at = now()
          where id = $1 returning id, title, status, completed_at`,
        [req.params.testId]);
      await client.query("commit");
      return res.status(201).json({ test: completed.rows[0], release: release.rows[0], questionCount: v.question_count });
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({ error: "test_publish_unavailable" });
    } finally { client?.release(); }
  });


  return router;
}
