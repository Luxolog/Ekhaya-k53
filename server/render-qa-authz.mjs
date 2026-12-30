import { bearerTokenFromRequest, resolveSession } from "./render-qa-session.mjs";

/**
 * Auth middleware for Render QA API only.
 * It resolves session identity; each route must still enforce role, school,
 * target-record and learner/instructor scope authorization.
 */
export function requireRenderQaSession(pool) {
  return async function renderQaSessionMiddleware(req, res, next) {
    try {
      const token = bearerTokenFromRequest(req);
      const actor = await resolveSession(pool, token);
      if (!actor) {
        return res.status(401).json({ error: "authentication_required" });
      }
      req.k53Actor = actor;
      return next();
    } catch {
      return res.status(503).json({ error: "authentication_unavailable" });
    }
  };
}

/**
 * Require a current active membership in a specific school and one of the
 * allowed roles. The school ID is a route parameter, but its authority comes
 * from the verified DB membership lookup, not from the client claim.
 */
export function requireSchoolRole(pool, allowedRoles) {
  const roles = [...new Set(allowedRoles)];
  if (!roles.length || roles.some(role => !["owner", "admin", "instructor", "learner"].includes(role))) {
    throw new Error("Invalid school-role middleware configuration.");
  }

  return async function schoolRoleMiddleware(req, res, next) {
    const actor = req.k53Actor;
    const schoolId = req.params.schoolId;
    if (!actor?.userId || !schoolId) {
      return res.status(403).json({ error: "school_access_denied" });
    }
    try {
      const result = await pool.query(
        `select m.role, s.status as school_status
           from k53_app.school_memberships m
           join k53_app.schools s on s.id = m.school_id
           join k53_app.users u on u.id = m.user_id
          where m.school_id = $1
            and m.user_id = $2
            and m.status = 'active'
            and s.status = 'active'
            and u.account_status = 'active'
          limit 1`,
        [schoolId, actor.userId]
      );
      if (!result.rowCount || !roles.includes(result.rows[0].role)) {
        return res.status(403).json({ error: "school_access_denied" });
      }
      req.k53SchoolMembership = { schoolId, role: result.rows[0].role };
      return next();
    } catch {
      return res.status(503).json({ error: "authorization_unavailable" });
    }
  };
}
