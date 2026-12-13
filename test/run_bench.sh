#!/usr/bin/env bash
# Rebuilds a scratch DB at realistic volume and times the main screens' queries.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"; DB=${DB:-mob_bench}
dropdb --if-exists "$DB"; createdb "$DB"
for f in "$DIR/test/supabase_stub.sql" "$DIR"/supabase/migrations/*.sql "$DIR/test/bench_seed.sql"; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null
done
psql -q -d "$DB" -f "$DIR/test/bench_queries.sql" 2>&1 | grep -E '^(Q[0-9]|Time)'
