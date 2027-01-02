import express from "express";
import pg from "pg";
import { createRenderQaAuthRouter } from "./render-native-auth-routes.mjs";
import { createRenderQaAccountRouter } from "./render-qa-account-routes.mjs";
import { createRenderQaBuilderRouter } from "./render-qa-builder-routes.mjs";
import { createRenderQaSchoolRouter } from "./render-qa-school-routes.mjs";
import { createRenderQaLearnerRouter } from "./render-qa-learner-routes.mjs";
import { createRenderQaAttemptRouter } from "./render-qa-attempt-routes.mjs";
import { createRenderQaMediaRouter } from "./render-qa-media-routes.mjs";
import { createRenderQaCategoryRouter } from "./render-qa-category-routes.mjs";
import { createRenderQaManualRouter } from "./render-qa-manual-routes.mjs";
import { createRenderQaActivityRouter } from "./render-qa-activity-routes.mjs";
import { createRenderQaPrivateStorage } from "./render-qa-private-storage.mjs";

const { Pool } = pg;
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// Browser QA frontend is cross-origin hosted. Allow exactly one configured HTTPS
// origin; no wildcard, cookies, or credentialed CORS. API auth remains bearer-token.
const qaFrontendOrigin = process.env.K53_RENDER_QA_FRONTEND_ORIGIN;
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser clients / health checks
  if (!qaFrontendOrigin || origin !== qaFrontendOrigin || !/^https:\/\//i.test(origin)) {
    return res.status(403).json({ error: "render_qa_origin_not_allowed" });
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");
  if (req.method === "OPTIONS") return res.status(204).end();
  return next();
});

const port = Number(process.env.PORT || 10000);
const databaseUrl = process.env.RENDER_DATABASE_URL;
const target = process.env.K53_DATABASE_TARGET;

if (target !== "render-qa") {
  console.error("K53 Render API refuses startup: K53_DATABASE_TARGET must be render-qa.");
  process.exit(1);
}
if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
  console.error("K53 Render API requires a server-side PostgreSQL RENDER_DATABASE_URL.");
  process.exit(1);
}
if (/localhost|127\.0\.0\.1/i.test(databaseUrl)) {
  console.error("K53 Render API refuses local DB URLs.");
  process.exit(1);
}

// Render's managed Postgres endpoint may present a self-signed chain.
// Prefer an explicitly supplied CA for certificate verification. If no CA is
// configured, retain TLS encryption but disable chain verification; never
// disable TLS itself. Set RENDER_DATABASE_CA_CERT to restore strict validation.
const databaseCaCert = process.env.RENDER_DATABASE_CA_CERT;
const databaseTls = databaseCaCert
 ? { ca: databaseCaCert, rejectUnauthorized: true }
 : { rejectUnauthorized: false };

const pool = new Pool({
 connectionString: databaseUrl,
 ssl: databaseTls,
 max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  application_name: "ekhaya-k53-render-qa-api",
});

// Render's deployment health check must measure process liveness only. Keep it
// independent of PostgreSQL so an unavailable database cannot prevent the HTTP
// service from becoming available for diagnosis.
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "ekhaya-k53-render-qa-api",
    check: "liveness",
    readinessEndpoint: "/api/ready",
  });
});

// Readiness is deliberately separate: this endpoint proves the QA database
// connection and target, and must not be used as Render's process health check.
app.get("/api/ready", async (_req, res) => {
  try {
    const result = await pool.query(
      "select current_database() as database_name, current_user as database_user, version() as postgres_version"
    );
    if (!/ekhaya_k53_qa_db/i.test(result.rows[0].database_name)) {
      return res.status(503).json({ status: "blocked", reason: "unexpected_database" });
    }
    return res.json({
      status: "ready",
      service: "ekhaya-k53-render-qa-api",
      database: result.rows[0].database_name,
      postgres: result.rows[0].postgres_version,
      applicationParity: false,
      privateMediaConfigured: Boolean(privateMediaStorage),
    });
  } catch (error) {
    // Log only non-secret diagnostic fields; never print connection strings.
    console.error("K53 Render QA database readiness check failed", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(503).json({ status: "unavailable", database: "unreachable" });
  }
});

// Exchange a Supabase-verified access token for a short-lived Render QA session.
app.use("/api/auth", createRenderQaAuthRouter(pool));
app.use("/api/account", createRenderQaAccountRouter(pool));
app.use("/api/builder", createRenderQaBuilderRouter(pool));
app.use("/api/categories", createRenderQaCategoryRouter(pool));
app.use("/api/manual", createRenderQaManualRouter(pool));
app.use("/api/activity", createRenderQaActivityRouter(pool));
app.use("/api/schools", createRenderQaSchoolRouter(pool));
app.use("/api/learners", createRenderQaLearnerRouter(pool));
app.use("/api/attempts", createRenderQaAttemptRouter(pool));
const privateMediaStorage = createRenderQaPrivateStorage();
app.use("/api/media", createRenderQaMediaRouter(pool, privateMediaStorage));

app.use("/api", (_req, res) => {
  res.status(501).json({
    error: "render_migration_incomplete",
    message: "This K53 API functionality is not enabled on Render QA yet.",
  });
});

app.use((_req, res) => {
  res.status(404).send("K53 Render QA API is online. Frontend routing is not configured here.");
});

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`K53 Render QA API listening on port ${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
