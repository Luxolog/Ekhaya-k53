import express from "express";
import pg from "pg";
import { createRenderQaAccountRouter } from "./render-qa-account-routes.mjs";
import { createRenderQaBuilderRouter } from "./render-qa-builder-routes.mjs";
import { createRenderQaSchoolRouter } from "./render-qa-school-routes.mjs";
import { createRenderQaLearnerRouter } from "./render-qa-learner-routes.mjs";
import { createRenderQaAttemptRouter } from "./render-qa-attempt-routes.mjs";
import { createRenderQaMediaRouter } from "./render-qa-media-routes.mjs";
import { createRenderQaAuthBridgeRouter } from "./render-qa-auth-bridge.mjs";\nimport { createSupabasePrivateK53Storage } from "./render-qa-supabase-private-storage.mjs";

const { Pool } = pg;
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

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

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: true },
  max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  application_name: "ekhaya-k53-render-qa-api",
});

app.get("/api/health", async (_req, res) => {
  try {
    const result = await pool.query(
      "select current_database() as database_name, current_user as database_user, version() as postgres_version"
    );
    if (result.rows[0].database_name !== "ekhaya_k53_qa_db" ||
        result.rows[0].database_user !== "ekhaya_k53_qa_db_user") {
      return res.status(503).json({ status: "blocked", reason: "unexpected_database_identity" });
    }
    return res.json({
      status: "ok",
      service: "ekhaya-k53-render-qa-api",
      database: result.rows[0].database_name,
      postgres: result.rows[0].postgres_version,
      applicationParity: false,
    });
  } catch {
    return res.status(503).json({ status: "unavailable", database: "unreachable" });
  }
});

// Account and first personal builder endpoints require a verified persisted session.
// No signup/login or role mutation endpoints are enabled yet.
app.use("/api/account", createRenderQaAccountRouter(pool));
app.use("/api/builder", createRenderQaBuilderRouter(pool));
app.use("/api/schools", createRenderQaSchoolRouter(pool));
app.use("/api/learners", createRenderQaLearnerRouter(pool));
app.use("/api/attempts", createRenderQaAttemptRouter(pool));
const privateK53Storage = process.env.SUPABASE_STORAGE_URL && process.env.SUPABASE_STORAGE_SERVICE_ROLE_KEY\n  ? createSupabasePrivateK53Storage()\n  : null;\napp.use("/api/media", createRenderQaMediaRouter(pool, privateK53Storage));

app.all("/api/*", (_req, res) => {
  res.status(501).json({
    error: "render_migration_incomplete",
    message: "This K53 API functionality is not enabled on Render QA yet.",
  });
});

app.get("*", (_req, res) => {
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
