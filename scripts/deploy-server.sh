#!/usr/bin/env bash
# Asks Render to build the agent server anew, and waits until the new version is really online. deploy.yml runs it.
# Render's first answer only means that it will begin. How it went stands in GitHub's list of deployments, where Render
# writes it down itself. If it failed, it's tried once more: now and then a download breaks off while it builds.
# A failed build changes nothing online. The version before it stays there.
# HOOK is the deploy address and a key by itself, so it never shows up in the log. GH_TOKEN only reads the list.
set -euo pipefail
if [ -z "${HOOK:-}" ]; then echo "::notice::RENDER_DEPLOY_HOOK_URL isn't there yet, so nothing was sent to Render"; exit 0; fi
place="repos/$GITHUB_REPOSITORY/deployments"
# Seconds between two looks, until a deploy has to show up in the list, and until it has to be done
every="${EVERY:-10}" shows="${SHOWS:-120}" done_in="${DONE_IN:-900}"

# The newest one at or after a moment: its number, its commit and the moment it began
newest() {
  gh api "$place?per_page=10" --jq "[.[] | select(.environment == \"develop - paperplay-agents\" and .created_at >= \"$1\")][0] // empty | \"\(.id) \(.sha[0:7]) \(.created_at)\"" || true
}

deploy() {
  local since status found id="" state="" started=$SECONDS
  since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  status="$(curl -sS -m 60 -o /dev/null -w '%{http_code}' -X POST "$HOOK" 2> /dev/null)" || true
  echo "Render answered $status"
  case "$status" in 2*) ;; *) return 1 ;; esac
  while [ $((SECONDS - started)) -lt "$done_in" ]; do
    sleep "$every"
    if [ -z "$id" ]; then
      found="$(newest "$since")"
      if [ -z "$found" ]; then
        [ $((SECONDS - started)) -lt "$shows" ] || { echo "Render began nothing"; return 1; }
        continue
      fi
      id="${found%% *}"
      echo "it began: ${found#* }"
    fi
    state="$(gh api "$place/$id/statuses" --jq '.[0].state // empty' || true)"
    case "$state" in
      success)
        address="$(gh api "$place/$id/statuses" --jq '.[0].environment_url // empty')"
        echo "online after $((SECONDS - started)) seconds"
        return 0
        ;;
      failure | error | inactive)
        echo "it failed after $((SECONDS - started)) seconds. The reason is only in Render's own log"
        return 1
        ;;
    esac
  done
  echo "it isn't done after $done_in seconds"
  return 1
}

address=""
deploy || { echo "::warning::Render's deploy failed, so it's tried once more"; deploy; } || {
  echo "::error::Render's deploy failed twice. The version before it is still online"
  exit 1
}
# A new server needs some seconds until it answers
for _ in $(seq 1 30); do
  said="$(curl -fsS -m 20 "$address/health" 2> /dev/null)" && { echo "it answers: $said"; exit 0; }
  sleep "$every"
done
echo "::error::The new version is online, but it doesn't answer"
exit 1
