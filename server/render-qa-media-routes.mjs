import express from "express";
import crypto from "node:crypto";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

/**
 * Private question media proxy for Render QA.
 * Media bytes must be provided by a private storage adapter, never a public URL.
 * Adapter contract: getObject({ storagePath }) -> { body: Buffer, contentType: string }.
 */
export function createRenderQaMediaRouter(pool, privateStorage) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/questions/:questionId/image", async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.questionId)) return res.status(400).json({ error: "invalid_question_id" });
    try {
      const access = await pool.query(
        `select q.image_path, tq.test_id, a.school_id
           from k53_app.builder_questions q
           join k53_app.builder_test_questions tq on tq.question_id = q.id
           join k53_app.learner_test_assignments a on a.test_id = tq.test_id
           join k53_app.school_memberships m on m.school_id = a.school_id
          where q.id = $1 and a.learner_user_id = $2 and a.status in ('assigned','started')
            and m.user_id = $2 and m.role = 'learner' and m.status = 'active'
            and q.image_path is not null
          limit 1`,
        [req.params.questionId, req.k53Actor.userId]);
      if (!access.rowCount) return res.status(404).json({ error: "private_media_not_found_or_forbidden" });
      if (!privateStorage || typeof privateStorage.getObject !== "function")
        return res.status(503).json({ error: "private_storage_not_configured" });
      const object = await privateStorage.getObject({ storagePath: access.rows[0].image_path });
      if (!object?.body || !Buffer.isBuffer(object.body) || !/^image\/(png|jpeg|webp|gif)$/.test(object.contentType))
        return res.status(502).json({ error: "private_media_invalid" });
      res.set("Content-Type", object.contentType);
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Content-Security-Policy", "default-src 'none'; sandbox");
      res.set("Content-Length", String(object.body.length));
      return res.status(200).send(object.body);
    } catch { return res.status(503).json({ error: "private_media_unavailable" }); }
  });

  router.get("/tests/:testId/questions/:questionId/image", async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.testId) || !/^[0-9a-f-]{36}$/i.test(req.params.questionId))
      return res.status(400).json({ error: "invalid_media_id" });
    try {
      const access = await pool.query(
        `select q.image_path
           from k53_app.builder_tests t
           join k53_app.builder_test_questions tq on tq.test_id = t.id
           join k53_app.builder_questions q on q.id = tq.question_id
          where t.id = $1 and q.id = $2 and t.created_by = $3 and q.image_path is not null
            and (t.school_id is null or exists (
              select 1 from k53_app.school_memberships m
               where m.school_id = t.school_id and m.user_id = $3 and m.status = 'active'
                 and m.role = any(array['owner','admin','instructor']::text[])
            ))`,
        [req.params.testId, req.params.questionId, req.k53Actor.userId]);
      if (!access.rowCount) return res.status(404).json({ error: "private_media_not_found_or_forbidden" });
      if (!privateStorage || typeof privateStorage.getObject !== "function")
        return res.status(503).json({ error: "private_storage_not_configured" });
      const object = await privateStorage.getObject({ storagePath: access.rows[0].image_path });
      if (!object?.body || !Buffer.isBuffer(object.body) || !/^image\/(png|jpeg|webp|gif)$/.test(object.contentType))
        return res.status(502).json({ error: "private_media_invalid" });
      res.set("Content-Type", object.contentType);
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Content-Security-Policy", "default-src 'none'; sandbox");
      res.set("Content-Length", String(object.body.length));
      return res.status(200).send(object.body);
    } catch { return res.status(503).json({ error: "private_media_unavailable" }); }
  });

  return router;
}
