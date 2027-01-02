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

  router.post("/questions/:questionId/image", express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: "5mb" }), async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.questionId)) return res.status(400).json({ error: "invalid_question_id" });
    if (!privateStorage || typeof privateStorage.putObject !== "function") return res.status(503).json({ error: "private_storage_not_configured" });
    const body = req.body;
    const contentType = req.headers["content-type"];
    if (!Buffer.isBuffer(body) || !body.length || body.length > 5 * 1024 * 1024) return res.status(400).json({ error: "invalid_image_body" });
    const signatures = { "image/png": Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), "image/jpeg": Buffer.from([0xff,0xd8,0xff]), "image/gif": Buffer.from("GIF8"), "image/webp": Buffer.from("RIFF") };
    if (!signatures[contentType] || !body.subarray(0, signatures[contentType].length).equals(signatures[contentType]) || (contentType === "image/webp" && body.toString("ascii",8,12) !== "WEBP")) return res.status(415).json({ error: "unsupported_or_invalid_image" });
    try {
      const access = await pool.query(
        `select q.id, q.image_path from k53_app.builder_questions q
          where q.id = $1
            and not exists (select 1 from k53_app.builder_test_questions tq join k53_app.builder_tests t on t.id=tq.test_id where tq.question_id=q.id and t.status='completed')
            and ((q.school_id is null and q.created_by = $2) or (q.school_id is not null and exists (
              select 1 from k53_app.school_memberships m join k53_app.schools s on s.id=m.school_id join k53_app.users u on u.id=m.user_id where m.school_id=q.school_id and m.user_id=$2
                and m.status='active' and s.status='active' and u.account_status='active' and m.role=any(array['owner','admin','instructor']::text[]))))`,
        [req.params.questionId, req.k53Actor.userId]);
      if (!access.rowCount) return res.status(404).json({ error: "editable_question_not_found" });
      const storagePath = await privateStorage.putObject({ body, contentType });
      await pool.query("update k53_app.builder_questions set image_path=$1 where id=$2", [storagePath, req.params.questionId]);
      return res.status(201).json({ imagePath: storagePath, contentType, size: body.length });
    } catch { return res.status(503).json({ error: "private_image_upload_failed" }); }
  });

  router.get("/questions/:questionId/image", async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.questionId)) return res.status(400).json({ error: "invalid_question_id" });
    try {
      const access = await pool.query(
        `select q.image_path, tq.test_id, a.school_id
           from k53_app.builder_questions q
           join k53_app.builder_test_questions tq on tq.question_id = q.id
           join k53_app.learner_test_assignments a on a.test_id = tq.test_id
           join k53_app.school_memberships m on m.school_id = a.school_id
          join k53_app.schools s on s.id = a.school_id
          join k53_app.users u on u.id = m.user_id
          where q.id = $1 and a.learner_user_id = $2 and a.status in ('assigned','started')
            and m.user_id = $2 and m.role = 'learner' and m.status = 'active'
            and s.status = 'active' and u.account_status = 'active'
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
          where t.id = $1 and q.id = $2 and q.image_path is not null
            and ((t.school_id is null and t.created_by = $3) or (t.school_id is not null and exists (
              select 1 from k53_app.school_memberships m
               join k53_app.schools s on s.id = m.school_id join k53_app.users u on u.id = m.user_id
               where m.school_id = t.school_id and m.user_id = $3 and m.status = 'active'
                 and s.status = 'active' and u.account_status = 'active' and m.role = any(array['owner','admin','instructor']::text[])
            )))`,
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

  router.get("/attempts/:attemptId/questions/:questionId/image", async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.attemptId) || !/^[0-9a-f-]{36}$/i.test(req.params.questionId)) return res.status(400).json({ error: "invalid_media_id" });
    try {
      const access = await pool.query(
        `select q.image_object_key_snapshot as image_path
           from k53_app.learner_test_attempts a
           join k53_app.builder_test_release_questions q on q.release_id=a.release_id
          where a.id=$1 and a.learner_user_id=$2 and q.id=$3 and q.image_object_key_snapshot is not null`,
        [req.params.attemptId, req.k53Actor.userId, req.params.questionId]);
      if (!access.rowCount) return res.status(404).json({ error: "attempt_media_not_found_or_forbidden" });
      if (!privateStorage || typeof privateStorage.getObject !== "function") return res.status(503).json({ error: "private_storage_not_configured" });
      const object = await privateStorage.getObject({ storagePath: access.rows[0].image_path });
      if (!object?.body || !Buffer.isBuffer(object.body) || !/^image\/(png|jpeg|webp|gif)$/.test(object.contentType)) return res.status(502).json({ error: "private_media_invalid" });
      res.set("Content-Type", object.contentType);
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Content-Length", String(object.body.length));
      return res.status(200).send(object.body);
    } catch { return res.status(503).json({ error: "private_media_unavailable" }); }
  });

  return router;
}
