#!/usr/bin/env bash
set -Eeuo pipefail

: "${DATABASE_URL:?DATABASE_URL must point to the isolated Render K53 QA database}"
if [[ "${K53_ALLOW_ISOLATED_RENDER_QA:-}" != "true" ]]; then
  echo "Refusing hosted database access without explicit isolated QA opt-in." >&2
  exit 4
fi
node -e 'const u=new URL(process.env.DATABASE_URL); if(!["postgres:","postgresql:"].includes(u.protocol))process.exit(2); if(!u.hostname.includes("render"))process.exit(3); if(!u.pathname.includes("ekhaya_k53_qa_db")&&!u.pathname.includes("ekhaya-k53-qa-db")){console.error("DB name must identify isolated K53 QA");process.exit(4)}'

echo "Connecting to explicitly identified isolated Render QA database..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -c "select current_database() as database_name, current_user as connection_role, version() as postgres_version;"
echo "PASS: isolated QA DB connection only. No schema, data, migrations, or production services were changed."
echo "LIMIT: this smoke check does not migrate the app or provide Supabase Auth/PostgREST/Storage/browser E2E."
