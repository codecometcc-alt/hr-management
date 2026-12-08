#!/usr/bin/env bash
# Usage: supabase/tests/run-task-tests.sh postgresql://.../scratch_db   (an EMPTY throwaway database)
set -euo pipefail
cd "$(dirname "$0")"
db="${1:?pass the URL of an empty scratch database}"
psql "$db" -q -v ON_ERROR_STOP=1 -f task_stubs.sql
psql "$db" -q -v ON_ERROR_STOP=1 -f ../migrations/20261208000000_task_management.sql
psql "$db" -q -v ON_ERROR_STOP=1 -f ../migrations/20261208000000_task_management.sql
psql "$db" -q -o /dev/null -f task_lifecycle.sql
echo "All task lifecycle checks passed."