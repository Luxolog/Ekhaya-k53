import express from "express";
import { requireRenderQaSession } from "./render-qa-authz.mjs";

const EDIT_ROLES = ["owner", "admin", "instructor"];

/** School-scoped category management; authorization is resolved from active DB membership. */
export function createRenderQaCategoryRouter(pool) {
  const router = express.Router();
  router.use(requireRenderQaSession(pool));

  router.get("/", async (req, res) => {
    const schoolId = typeof req.query.schoolId === "string" ? req.query.schoolId : null;
    try {
      if (schoolId) {
        const membership = await pool.query(
          `select role from k53_app.school_memberships
            where school_id = $1 and user_id = $2 and status = 'active'
              and role = any($3::text[]) limit 1`,
          [schoolId, req.k53Actor.userId, ["owner", "admin", "instructor", "learner"]]);
        if (!membership.rowCount) return res.status(403).json({ error: "school_access_denied" });
      }
      const result = await pool.query(
        `select id, school_id, content_scope, name, description, status, created_at, updated_at
           from k53_app.question_categories
          where status = 'active' and
            (content_scope = 'platform_shared' or ($1::uuid is not null and school_id = $1))
          order by content_scope, name`,
        [schoolId]);
      return res.json({ categories: result.rows });
    } catch { return res.status(503).json({ error: "question_categories_unavailable" }); }
  });

  router.post("/", async (req, res) => {
    const schoolId = typeof req.body?.schoolId === "string" ? req.body.schoolId : "";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    if (!schoolId || !name || name.length > 120 || description.length > 1000) {
      return res.status(400).json({ error: "invalid_category_payload" });
    }
    try {
      const membership = await pool.query(
        `select role from k53_app.school_memberships
          where school_id = $1 and user_id = $2 and status = 'active'
            and role = any($3::text[]) limit 1`,
        [schoolId, req.k53Actor.userId, EDIT_ROLES]);
      if (!membership.rowCount) return res.status(403).json({ error: "school_content_edit_denied" });
      const result = await pool.query(
        `insert into k53_app.question_categories
           (school_id, content_scope, name, description, created_by)
         values ($1, 'school_owned', $2, $3, $4)
         returning id, school_id, content_scope, name, description, status, created_at, updated_at`,
        [schoolId, name, description, req.k53Actor.userId]);
      return res.status(201).json({ category: result.rows[0] });
    } catch (error) {
      if (error?.code === "23505") return res.status(409).json({ error: "category_name_already_exists" });
      return res.status(503).json({ error: "question_category_create_unavailable" });
    }
  });

  router.patch("/:categoryId", async (req, res) => {
    const schoolId = typeof req.body?.schoolId === "string" ? req.body.schoolId : "";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const status = req.body?.status === "archived" ? "archived" : "active";
    if (!schoolId || !name || name.length > 120 || description.length > 1000) {
      return res.status(400).json({ error: "invalid_category_payload" });
    }
    try {
      const membership = await pool.query(
        `select role from k53_app.school_memberships
          where school_id = $1 and user_id = $2 and status = 'active'
            and role = any($3::text[]) limit 1`,
        [schoolId, req.k53Actor.userId, EDIT_ROLES]);
      if (!membership.rowCount) return res.status(403).json({ error: "school_content_edit_denied" });
      const result = await pool.query(
        `update k53_app.question_categories
            set name = $1, description = $2, status = $3, updated_at = now()
          where id = $4 and school_id = $5 and content_scope = 'school_owned'
          returning id, school_id, content_scope, name, description, status, updated_at`,
        [name, description, status, req.params.categoryId, schoolId]);
      if (!result.rowCount) return res.status(404).json({ error: "school_category_not_found" });
      return res.json({ category: result.rows[0] });
    } catch (error) {
      if (error?.code === "23505") return res.status(409).json({ error: "category_name_already_exists" });
      return res.status(503).json({ error: "question_category_update_unavailable" });
    }
  });

  return router;
}
