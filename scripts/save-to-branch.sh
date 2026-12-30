#!/usr/bin/env bash
# For workflows only: commits files that a workflow made to the day's branch, and nothing else.
# Use: BRANCH=feature/day07-formats save-to-branch.sh "<what it is>" <path>...
set -euo pipefail
what=$1
shift
day=$(sed -nE 's#^feature/day([0-9]+[a-z]?)-.*#\1#p' <<<"$BRANCH")
[ -n "$day" ] || { echo "$BRANCH isn't a day's branch"; exit 1; }

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A -- "$@"
if git diff --cached --quiet; then echo "nothing changed"; exit 0; fi
git commit -q -m "day $day - $what"
# The branch may have moved on while the workflow ran
git pull -q --rebase origin "$BRANCH"
git push -q origin "HEAD:$BRANCH"
