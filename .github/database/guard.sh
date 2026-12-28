#!/usr/bin/env bash
# Checks that the "database" environment waits for approval and only takes main, and says which setting is missing if not.
set -euo pipefail
fail() { echo "::error::$1 Fix it in Settings > Environments > database. See README.md, step 5."; exit 1; }
settings=$(gh api "repos/$GITHUB_REPOSITORY/environments/database") || fail "GitHub can't show an environment named database."
echo "Rules found: $(jq -c '{rules: [.protection_rules[]?.type], branches: .deployment_branch_policy}' <<< "$settings")"
jq -e 'any(.protection_rules[]?; .type == "required_reviewers")' <<< "$settings" > /dev/null || fail "The database environment has no required reviewer."
jq -e '.deployment_branch_policy != null' <<< "$settings" > /dev/null || fail "The database environment accepts any branch, not only main."
