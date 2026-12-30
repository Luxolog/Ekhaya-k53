-- Render PostgreSQL bootstrap validation only.
-- This deliberately does NOT create the K53 application schema until the full
-- source schema (tables, enum types, constraints, indexes, triggers, policies,
-- and all RPCs) has been exported and reviewed. Never run partial app schema.

CREATE SCHEMA IF NOT EXISTS migration_meta;
CREATE TABLE IF NOT EXISTS migration_meta.migration_runs (
  id BIGSERIAL PRIMARY KEY,
  migration_name TEXT NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT NOT NULL
);
INSERT INTO migration_meta.migration_runs(migration_name,note)
VALUES ('render-k53-bootstrap-20261230','Initial target DB validation marker; application schema/data not imported yet.')
ON CONFLICT (migration_name) DO NOTHING;

-- Verify target connectivity and PostgreSQL version:
-- SELECT current_database(), current_user, version();
-- SELECT * FROM migration_meta.migration_runs;
