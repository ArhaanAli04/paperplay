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
# The store of the saved visuals. Both addresses have the same one, because there's one agent server. It's made here the
# first time. Its id is no secret, but only Cloudflare knows it
config=worker/wrangler.jsonc
there="$(mktemp)"
stores() { npx wrangler kv namespace "$@" --config "$config" > "$there" 2>&1; }
id_of_store() { sed -n '/^\[/,$p' "$there" | jq -r 'map(select(.title == "paperplay-visuals")) | .[0].id // empty'; }
if stores list; then
  id="$(id_of_store)"
  [ -n "$id" ] || { stores create paperplay-visuals && stores list && id="$(id_of_store)"; }
  [[ "$id" =~ ^[0-9a-f]{32}$ ]] || { echo "Cloudflare didn't say which store it is"; exit 1; }
  echo "the store for visuals is there"
  sed "s/{ \"binding\": \"VISUALS\" }/{ \"binding\": \"VISUALS\", \"id\": \"$id\" }/" "$config" > worker/send.jsonc
elif grep -qi "authentication\|code: 10000\|permission" "$there"; then
  echo "::warning::The key for Cloudflare may not use a store, so no visual can be saved. It needs “Workers KV Storage: Edit”"
  sed 's/{ "binding": "VISUALS" }//' "$config" > worker/send.jsonc
else
  # Going on without it would hide every saved visual until the next time
  echo "Cloudflare didn't answer about the store"; exit 1
fi
trap 'rm -f worker/send.jsonc' EXIT
said="$(mktemp)"
WRANGLER_SEND_METRICS=false WRANGLER_OUTPUT_FILE_PATH="$said" npx wrangler deploy --config worker/send.jsonc --env "$where"
# One line of JSON for each thing that happened. The one about the deploy has the addresses
address="$(jq -rs '[.[] | select(.type == "deploy") | .targets[]? | select(startswith("https://"))][0] // empty' "$said")"
[ -n "$address" ] || { echo "Cloudflare gave no address"; exit 1; }
echo "address=$address" >> "${GITHUB_OUTPUT:-/dev/stdout}"
