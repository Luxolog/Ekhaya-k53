#!/usr/bin/env node
/**
 * K53 Render QA migration harness.
 *
 * This intentionally does NOT replay Supabase migrations or transfer data.
 * Only reviewed, Render-specific SQL in scripts/render-migrations/ is eligible.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pg from "pg";

const { Client } = pg;
const apply = process.argv.includes("--apply");
const dryRun = !apply || process.argv.includes("--dry-run");

// The current 14-file bundle is a Render-specific QA schema foundation, not
// proof of full Supabase feature parity. Block accidental writes until the
// required schema/API contract has been reviewed and explicitly confirmed.
// Dry-run remains available meanwhile.
const schemaParityConfirmed = process.env.K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED === "YES";
const coreWorkflowQaConfirmed = process.env.K53_RENDER_QA_CORE_WORKFLOW_CONFIRMED === "YES";
if (apply && !dryRun && !schemaParityConfirmed && !coreWorkflowQaConfirmed) {
  console.error("Refusing schema apply: set K53_RENDER_QA_CORE_WORKFLOW_CONFIRMED=YES only after reviewing docs/RENDER_K53_CORE_WORKFLOW_QA_PROFILE.md, or use K53_RENDER_QA_SCHEMA_PARITY_CONFIRMED=YES after full parity review.");
  process.exit(2);
}
if (apply && !dryRun && coreWorkflowQaConfirmed && !schemaParityConfirmed) {
  console.log("Apply scope: CORE WORKFLOW QA ONLY. Full Supabase parity is NOT confirmed; import and private-media workflows are excluded.");
}
const target = process.env.K53_MIGRATION_TARGET;
const connectionString = process.env.RENDER_DATABASE_URL;

if (target !== "render-qa") {
  console.error("Refusing: set K53_MIGRATION_TARGET=render-qa explicitly.");
  process.exit(2);
}
if (!connectionString) {
  console.error("Missing server-side RENDER_DATABASE_URL.");
  process.exit(2);
}
if (!/^postgres(ql)?:\/\//i.test(connectionString)) {
  console.error("RENDER_DATABASE_URL must be a PostgreSQL URL.");
  process.exit(2);
}
if (/localhost|127\.0\.0\.1/i.test(connectionString)) {
  console.error("Refusing local DB target; use the Render QA external connection.");
  process.exit(2);
}

const migrationDir = path.resolve("scripts/render-migrations");
const files = fs.existsSync(migrationDir)
  ? fs.readdirSync(migrationDir).filter((f) => /^\d{3}_[a-z0-9_-]+\.sql$/i.test(f) && !f.includes('_verify') && !f.includes('_preflight')).sort()
  : [];

if (files.length === 0) {
  console.log("No reviewed Render-specific SQL files found. No database changes possible.");
  process.exit(0);
}

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: true },
  application_name: "ekhaya-k53-render-qa-migration",
  connectionTimeoutMillis: 10000,
});

try {
  await client.connect();
  const identity = await client.query(
    "select current_database() as db, current_user as usr, version() as version"
  );
  console.log("Connected target:", identity.rows[0].db, "as", identity.rows[0].usr);
  if (!/ekhaya_k53_qa_db/i.test(identity.rows[0].db)) {
    throw new Error("Unexpected database name. Refusing to continue.");
  }

  if (dryRun) {
    console.log("DRY RUN only. Pending reviewed SQL files:");
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationDir, file), "utf8");
      const checksum = crypto.createHash("sha256").update(sql).digest("hex");
      console.log(`- ${file} (${checksum})`);
    }
    console.log("Re-run with --apply to execute these SQL files on Render QA.");
    process.exit(0);
  }

  await client.query("begin");
  await client.query("create schema if not exists migration_meta");
  await client.query(`
    create table if not exists migration_meta.applied_migrations (
      filename text primary key,
      sha256 text not null,
      applied_at timestamptz not null default now(),
      applied_by text not null default current_user
    )
  `);
  await client.query("commit");

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationDir, file), "utf8");
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");
    const existing = await client.query(
      "select sha256 from migration_meta.applied_migrations where filename = $1",
      [file]
    );
    if (existing.rowCount) {
      if (existing.rows[0].sha256 !== checksum) {
        throw new Error(`Checksum changed for applied migration ${file}; stop and reconcile manually.`);
      }
      console.log("Already applied, checksum matches:", file);
      continue;
    }

    console.log("Applying:", file);
    // Each reviewed SQL file owns its transaction (BEGIN/COMMIT). Record its
    // checksum only after that transaction commits; do not wrap nested SQL
    // transactions, which PostgreSQL would silently flatten.
    await client.query(sql);
    await client.query("begin");
    try {
      await client.query(
        "insert into migration_meta.applied_migrations(filename, sha256) values ($1, $2)",
        [file, checksum]
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
  console.log("Render QA SQL migrations completed. Application parity is NOT implied.");
} catch (error) {
  console.error("Migration stopped:", error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
