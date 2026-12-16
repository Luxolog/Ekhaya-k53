#!/usr/bin/env bash
set -Eeuo pipefail

# Disposable, local-only K53 migration replay. Never reads project secrets or a remote DB URL.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

for command in supabase docker psql; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing prerequisite: $command" >&2
    exit 2
  fi
done

if ! docker info >/dev/null 2>&1; then
  echo "Docker is installed but its local engine is not running." >&2
  exit 2
fi

if [[ ! -f supabase/config.toml ]]; then
  echo "Missing local Supabase configuration." >&2
  exit 2
fi

cleanup() {
  supabase stop --no-backup >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

echo "Starting disposable local Supabase stack..."
supabase start

echo "Replaying every repository migration into the local database..."
supabase db reset --local --no-seed

STATUS_ENV="$(supabase status -o env)"
DB_URL="$(printf '%s\n' "$STATUS_ENV" | sed -n 's/^DB_URL=//p' | head -n 1 | tr -d '"')"
if [[ -z "$DB_URL" ]]; then
  echo "Could not obtain the local DB_URL from supabase status." >&2
  exit 3
fi
case "$DB_URL" in
  *localhost*|*127.0.0.1*) ;;
  *)
    echo "Refusing to run contract SQL against a non-local database URL." >&2
    exit 4
    ;;
esac

echo "Running read-only K53 database contract assertions..."
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/k53_database_contracts.sql

echo "PASS: local migration replay and K53 database contract checks completed."
echo "The local Supabase services will now be stopped by the exit cleanup."
