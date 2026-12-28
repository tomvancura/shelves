#!/usr/bin/env bash
# Works out which files in supabase/migrations/ are new since the last change that ran in the "database" environment,
# and shows them on the run's page. It only reads the repository and GitHub, never the database.
set -euo pipefail
shopt -s inherit_errexit
cd "$(git rev-parse --show-toplevel)"
folder=supabase/migrations
fail() { echo "::error::$1"; exit 1; }
versions() { sed -E 's/_.*//'; }

# The commit whose changes last ran successfully, or nothing if none has yet.
last_run() {
  local ids id
  ids=$(gh api "repos/$GITHUB_REPOSITORY/deployments?environment=database&per_page=100" --jq '.[].id')
  for id in $ids; do
    if [ "$(gh api "repos/$GITHUB_REPOSITORY/deployments/$id/statuses?per_page=100" --jq 'any(.[]; .state == "success")')" = true ]; then
      gh api "repos/$GITHUB_REPOSITORY/deployments/$id" --jq .sha
      return
    fi
  done
}

since=$(last_run)
files=$(ls "$folder")
odd=$(grep -vE '^[0-9]{14}_[a-z0-9_]+\.sql$' <<< "$files" || true)
[ -z "$odd" ] || fail "Name these like 20270131120000_what_it_does.sql, or they would be skipped: ${odd//$'\n'/, }"
twice=$(versions <<< "$files" | uniq -d)
[ -z "$twice" ] || fail "Two files share the number ${twice//$'\n'/, }"

if [ -n "$since" ]; then
  touched=$(git diff --no-renames --name-only --diff-filter=MDT "$since" HEAD -- "$folder")
  [ -z "$touched" ] || fail "Already live, so put the change in a new file instead of editing: ${touched//$'\n'/, }"
  old=$(git ls-tree --name-only "$since:$folder" | versions)
else
  old=$(cat .github/database/already-live.txt)
fi
new=$(awk -F_ 'NR == FNR { old[$1]; next } !($1 in old)' <(echo "$old") <(echo "$files"))
late=$(versions <<< "$new" | awk -v newest="$(sort <<< "$old" | tail -1)" 'NF && $0 <= newest')
[ -z "$late" ] || fail "New files need a later number than the ones already live: ${late//$'\n'/, }"
for file in $new; do
  if grep -qiE '^\s*(begin|commit|rollback)\s*;' "$folder/$file"; then
    fail "$file starts or ends a transaction. Take that out: each file already runs as one."
  fi
done

{
  if [ -z "$since" ]; then
    echo "## First run"
    echo "If the database has no record of its changes yet, these are marked as already live, without running them:"
    sed 's/^/- /' .github/database/already-live.txt
  fi
  if [ -n "$new" ]; then
    echo "## Database changes that run after a merge to main"
    for file in $new; do
      echo "### $file"
      echo "Lines that mention drop, delete or truncate:"
      echo '````sql'
      grep -niE '\b(drop|delete|truncate)\b' "$folder/$file" || echo "-- none"
      echo '````'
      echo "<details><summary>The whole file</summary>"
      echo
      echo '````sql'
      cat "$folder/$file"
      echo
      echo '````'
      echo "</details>"
      echo
    done
  else
    echo "No new database changes."
  fi
} >> "$GITHUB_STEP_SUMMARY"

{
  if [ -n "$new" ] || [ -z "$since" ]; then echo "needed=true"; else echo "needed=false"; fi
  echo "versions=$(versions <<< "$new" | xargs)"
} | tee -a "$GITHUB_OUTPUT"
