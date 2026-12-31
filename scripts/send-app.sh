#!/usr/bin/env bash
# Sends the built app and the service beside it to Cloudflare: main to the real address, develop to the preview address.
# deploy.yml runs it, with the two keys in its settings. The address goes to the next job.
set -euo pipefail
branch="$1"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] || [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then
  echo "::notice::CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID isn't there yet, so nothing was sent to Cloudflare"
  exit 0
fi
case "$branch" in
  main) where="" ;;
  develop) where="preview" ;;
  *) echo "only main and develop go online"; exit 1 ;;
esac
said="$(mktemp)"
WRANGLER_SEND_METRICS=false WRANGLER_OUTPUT_FILE_PATH="$said" npx wrangler deploy --config worker/wrangler.jsonc --env "$where"
# One line of JSON for each thing that happened. The one about the deploy has the addresses
address="$(jq -rs '[.[] | select(.type == "deploy") | .targets[]? | select(startswith("https://"))][0] // empty' "$said")"
[ -n "$address" ] || { echo "Cloudflare gave no address"; exit 1; }
echo "address=$address" >> "${GITHUB_OUTPUT:-/dev/stdout}"
