#!/usr/bin/env bash
# Rebuilds a scratch Postgres DB from the migrations and runs the rule tests.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB=${DB:-mob_test}
dropdb --if-exists "$DB"; createdb "$DB"
for f in "$DIR/test/supabase_stub.sql" "$DIR"/supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
psql -q -d "$DB" -f "$DIR/test/rules_test.sql"
