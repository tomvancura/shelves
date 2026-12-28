#!/usr/bin/env bash
# Runs the new files on the database in DATABASE_URL, in order and once each.
# PLANNED holds the numbers of the files that plan.sh found and showed. Anything else that is waiting stops the run.
# Each file and its line in the history run as one transaction, so a file that fails changes nothing.
# The history table is the one Supabase's own tools use.
set -euo pipefail
shopt -s inherit_errexit
cd "$(git rev-parse --show-toplevel)"
fail() { echo "::error::$1"; exit 1; }
[ -n "$DATABASE_URL" ] || fail "The DATABASE_URL secret is missing from the database environment."
# This repository's logs are public, and a database error can quote a row. So errors are short, with addresses hidden.
sql() {
  psql "$DATABASE_URL" --no-psqlrc -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=terse --single-transaction "$@" \
    2> >(sed -E "s/[^[:space:]\"'(=]+@[^[:space:]\"')]+/[hidden]/g" >&2)
}

if [ "$(sql -c "select to_regclass('supabase_migrations.schema_migrations') is null")" = t ]; then
  start="create schema if not exists supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);"
  if [ "$(sql -c "select to_regclass('public.shelves') is not null")" = t ]; then
    live=$(xargs < .github/database/already-live.txt)
    sql -c "$start" -c "insert into supabase_migrations.schema_migrations (version) select unnest(string_to_array('$live', ' '))"
    echo "Marked as already live, without running them: $live" | tee -a "$GITHUB_STEP_SUMMARY"
  else
    sql -c "$start"
  fi
fi

ran=$(sql -c "select version from supabase_migrations.schema_migrations")
waiting=()
for path in supabase/migrations/*.sql; do
  file=$(basename "$path" .sql) version=${path##*/} version=${version%%_*}
  if grep -qx "$version" <<< "$ran"; then continue; fi
  [[ " $PLANNED " == *" $version "* ]] || fail "$file hasn't run on the database, but wasn't in this run's plan. No change ran."
  waiting+=("$file")
done

for file in "${waiting[@]}"; do
  sql -o /dev/null -f "supabase/migrations/$file.sql" \
    -c "insert into supabase_migrations.schema_migrations (version, name) values ('${file%%_*}', '${file#*_}')" ||
    fail "$file failed and changed nothing. The app was not published. Changes listed above it did run."
  echo "Ran on the database: $file" | tee -a "$GITHUB_STEP_SUMMARY"
done
[ "${#waiting[@]}" -gt 0 ] || echo "Nothing left to run." | tee -a "$GITHUB_STEP_SUMMARY"
